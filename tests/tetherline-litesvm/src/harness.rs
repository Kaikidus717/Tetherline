//! Real-venue LiteSVM harness.
//!
//! Uses the official `phoenix-rise-litesvm-test` fixture with the deployed
//! Phoenix Eternal + Hawkeye programs (fetched from mainnet when
//! `PHOENIX_MAINNET_BPF_PROGRAMS=1`). TETHERLINE is loaded as an extra program.

use std::path::{Path, PathBuf};

use litesvm::types::TransactionMetadata;
use phoenix_rise_ix::constants::PHOENIX_PROGRAM_ID;
use phoenix_rise_ix::delegate_trader::{DelegateTraderParams, create_delegate_trader_ix};
use phoenix_rise_litesvm_test::{
    FixtureActor, FixtureMarket, SdkLocalnetContext, SdkLocalnetProgram,
    default_sdk_localnet_fixture, find_sdk_localnet_program_paths, parse_pubkey, parse_pubkeys,
};
use solana_instruction::Instruction;
use solana_pubkey::Pubkey;

/// Env override for the built TETHERLINE SBF artifact.
pub const PROGRAM_SO_ENV: &str = "TETHERLINE_PROGRAM_SO";

pub struct Harness {
    pub context: SdkLocalnetContext,
    pub program_id: Pubkey,
    pub owner: FixtureActor,
    pub agent_seed: String,
    pub agent: Pubkey,
    pub market: FixtureMarket,
    pub orderbook: Pubkey,
    pub perp_asset_map: Pubkey,
    pub global_trader_index: Vec<Pubkey>,
    pub active_trader_buffer: Vec<Pubkey>,
}

fn program_so_path() -> PathBuf {
    if let Ok(path) = std::env::var(PROGRAM_SO_ENV) {
        return PathBuf::from(path);
    }
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    home.join("tetherline-sbf-target/deploy/tetherline_program.so")
}

fn require_file(path: &Path) {
    if !path.exists() {
        panic!(
            "missing TETHERLINE SBF artifact at {}; build it with cargo build-sbf or set {}",
            path.display(),
            PROGRAM_SO_ENV
        );
    }
}

/// Build a harness around a fixture actor. Returns `None` only when the Rise
/// protocol artifacts are unavailable and mainnet-fetch mode is off.
pub fn setup_with_owner(owner_name: &str) -> Option<Harness> {
    let fixture = default_sdk_localnet_fixture().expect("default fixture should deserialize");
    let Some(program_paths) = find_sdk_localnet_program_paths() else {
        eprintln!(
            "skipping TETHERLINE LiteSVM tests: missing Phoenix artifacts. \
             Set PHOENIX_MAINNET_BPF_PROGRAMS=1 (and RISE_SDK_LOCALNET_REQUIRE_PROGRAMS=1)."
        );
        return None;
    };
    let so = program_so_path();
    require_file(&so);

    let program_id = tetherline_interface::PROGRAM_ID;
    let mut context = SdkLocalnetContext::new_with_programs(
        fixture,
        program_paths,
        [SdkLocalnetProgram::new(program_id, so)],
    );
    context.execute_setup();
    context.svm.warp_to_slot(200);

    let owner = context.actor(owner_name);
    let agent_seed = format!("tetherline-agent-{owner_name}");
    let agent = context.add_signer(&agent_seed, 1_000_000_000);
    let market = context.market("BTC");
    let orderbook = parse_pubkey(&market.orderbook).expect("BTC orderbook");
    let perp_asset_map =
        parse_pubkey(&context.fixture.addresses.perp_asset_map).expect("perp asset map");
    let global_trader_index = parse_pubkeys(&context.fixture.addresses.global_trader_index);
    let active_trader_buffer = parse_pubkeys(&context.fixture.addresses.active_trader_buffer);

    Some(Harness {
        context,
        program_id,
        owner,
        agent_seed,
        agent,
        market,
        orderbook,
        perp_asset_map,
        global_trader_index,
        active_trader_buffer,
    })
}

pub fn setup() -> Option<Harness> {
    setup_with_owner("taker0")
}

use borsh::BorshDeserialize;
use litesvm::types::FailedTransactionMetadata;
use phoenix_rise_ix::constants::PHOENIX_GLOBAL_CONFIGURATION;
use phoenix_rise_ix::hawkeye::{
    HawkeyeReturnData, HawkeyeTraderViewAccounts, ViewMarginReturn, create_hawkeye_view_margin_ix,
    decode_hawkeye_return_data,
};
use solana_compute_budget_interface::ComputeBudgetInstruction;
use tetherline_interface::args::{GuardedOrderArgs, OpenMandateArgs, SideArg, UpdateMandateArgs};
use tetherline_interface::state::Mandate;
use tetherline_sdk::{
    build_close_mandate_ix, build_guarded_order_ix, build_open_mandate_ix, build_update_mandate_ix,
};

pub fn with_budget(units: u32, mut instructions: Vec<Instruction>) -> Vec<Instruction> {
    let mut out = vec![ComputeBudgetInstruction::set_compute_unit_limit(units)];
    out.append(&mut instructions);
    out
}

impl Harness {
    pub fn owner_key(&self) -> Pubkey {
        parse_pubkey(&self.owner.pubkey).expect("owner pubkey")
    }

    pub fn trader_key(&self) -> Pubkey {
        parse_pubkey(&self.owner.trader_account).expect("trader account")
    }

    pub fn mandate_key(&self) -> Pubkey {
        tetherline_interface::pda::mandate_address(&self.trader_key()).0
    }

    pub fn guard_key(&self) -> Pubkey {
        tetherline_interface::pda::guard_address(&self.trader_key()).0
    }

    pub fn quote_decimals(&self) -> u8 {
        self.context.fixture_mint("fakeUsdc").decimals
    }

    pub fn price_ticks(&self, usd: f64) -> u64 {
        self.market.price_usd_to_ticks(usd, self.quote_decimals())
    }

    pub fn asset_id(&self) -> u32 {
        let data = self.context.account_data(&self.orderbook);
        u32::from_le_bytes(data[32..36].try_into().expect("asset id bytes"))
    }

    pub fn market_orderbook(&self, symbol: &str) -> Pubkey {
        parse_pubkey(&self.context.market(symbol).orderbook).expect("market orderbook")
    }

    pub fn prime_market(&mut self) {
        for name in [
            "oracleSetPrices",
            "splineUpdatePrices",
            "orderbookPlaceLevels",
        ] {
            self.context.send_fixture_transaction(name);
        }
    }

    /// Owner allows the guard PDA to sign Phoenix trades for its trader account.
    pub fn delegate_to_guard(&mut self) -> TransactionMetadata {
        let params = DelegateTraderParams::builder()
            .trader_wallet(self.owner_key())
            .trader_account(self.trader_key())
            .new_position_authority(self.guard_key())
            .build()
            .expect("delegate params");
        let ix: Instruction = create_delegate_trader_ix(params)
            .expect("delegate ix")
            .into();
        self.context.send_instructions_with_metadata(
            with_budget(400_000, vec![ix]),
            &self.owner.seed,
            "delegate-to-guard",
        )
    }

    pub fn open_mandate(&mut self, args: &OpenMandateArgs) -> TransactionMetadata {
        let ix = build_open_mandate_ix(self.owner_key(), self.trader_key(), self.orderbook, args);
        self.context.send_instructions_with_metadata(
            with_budget(600_000, vec![ix]),
            &self.owner.seed,
            "open-mandate",
        )
    }

    pub fn update_mandate(&mut self, args: &UpdateMandateArgs) -> TransactionMetadata {
        let ix = build_update_mandate_ix(self.owner_key(), self.mandate_key(), args);
        self.context.send_instructions_with_metadata(
            with_budget(300_000, vec![ix]),
            &self.owner.seed,
            "update-mandate",
        )
    }

    pub fn close_mandate(&mut self) -> TransactionMetadata {
        let ix = build_close_mandate_ix(self.owner_key(), self.mandate_key(), self.trader_key());
        self.context.send_instructions_with_metadata(
            with_budget(400_000, vec![ix]),
            &self.owner.seed,
            "close-mandate",
        )
    }

    pub fn margin(&mut self) -> ViewMarginReturn {
        let accounts = HawkeyeTraderViewAccounts {
            phoenix_program_id: *PHOENIX_PROGRAM_ID,
            global_config: *PHOENIX_GLOBAL_CONFIGURATION,
            global_trader_index: self.global_trader_index.clone(),
            active_trader_buffer: self.active_trader_buffer.clone(),
            perp_asset_map: self.perp_asset_map,
            trader: self.trader_key(),
        };
        let ix: Instruction = create_hawkeye_view_margin_ix(accounts).into();
        let tx =
            self.context
                .send_instructions_with_metadata(vec![ix], "payer", "hawkeye-view-margin");
        match decode_hawkeye_return_data(&tx.return_data.data).expect("decode Hawkeye margin") {
            HawkeyeReturnData::Margin(margin) => margin,
            _ => panic!("expected Hawkeye margin return"),
        }
    }

    pub fn guarded_order(
        &mut self,
        args: &GuardedOrderArgs,
    ) -> Result<TransactionMetadata, FailedTransactionMetadata> {
        let seed = self.agent_seed.clone();
        let agent = self.agent;
        self.guarded_order_as(&seed, agent, args)
    }

    /// Send `guarded_order` with an arbitrary signer/agent account (negative tests).
    pub fn guarded_order_as(
        &mut self,
        signer_seed: &str,
        agent: Pubkey,
        args: &GuardedOrderArgs,
    ) -> Result<TransactionMetadata, FailedTransactionMetadata> {
        let ix = build_guarded_order_ix(
            agent,
            self.trader_key(),
            self.perp_asset_map,
            self.orderbook,
            &self.global_trader_index,
            &self.active_trader_buffer,
            args,
        )
        .expect("build guarded order");
        self.context
            .try_send_instructions_with_metadata(with_budget(200_000, vec![ix]), signer_seed)
    }

    pub fn mandate(&self) -> Mandate {
        let data = self.context.account_data(&self.mandate_key());
        Mandate::try_from_slice(&data).expect("mandate deserialize")
    }

    pub fn mandate_data(&self) -> Option<Vec<u8>> {
        self.context
            .svm
            .get_account(&self.mandate_key())
            .map(|account| account.data)
    }

    pub fn trader_data(&self) -> Vec<u8> {
        self.context.account_data(&self.trader_key())
    }

    pub fn account_exists(&self, key: &Pubkey) -> bool {
        self.context.svm.get_account(key).is_some()
    }
}

pub fn default_open_args(h: &Harness) -> OpenMandateArgs {
    OpenMandateArgs {
        portfolio_index: 0,
        subaccount_index: h.owner.subaccount_index,
        agent: h.agent,
        orderbook: h.orderbook,
        expires_at_slot: 100_000,
        max_base_lots_per_order: 25,
        max_buy_price_ticks: h.price_ticks(100_500.0),
        min_sell_price_ticks: h.price_ticks(99_500.0),
        min_slots_between_orders: 0,
        max_orders_total: 100,
        min_free_collateral_quote_lots: 0,
        min_collateral_quote_lots: 1,
        max_maintenance_margin_quote_lots: u64::MAX,
        max_collateral_drop_quote_lots: u64::MAX,
        max_net_exposure_base_lots: u64::MAX,
        reduce_only: 0,
        allow_flip: 1,
    }
}

pub fn default_order(h: &Harness, side: SideArg, lots: u64) -> GuardedOrderArgs {
    let price_usd = match side {
        SideArg::Bid => 100_500.0,
        SideArg::Ask => 99_500.0,
    };
    default_order_at(h, side, lots, price_usd)
}

pub fn default_order_at(h: &Harness, side: SideArg, lots: u64, price_usd: f64) -> GuardedOrderArgs {
    GuardedOrderArgs {
        side,
        num_base_lots: lots,
        price_in_ticks: h.price_ticks(price_usd),
        last_valid_slot: 0,
        match_limit: 10,
        min_base_lots_to_fill: 1,
        global_trader_index_count: 0,
        active_trader_buffer_count: 0,
    }
}
