//! Real-venue LiteSVM harness.
//!
//! Uses the official `phoenix-rise-litesvm-test` fixture with the deployed
//! Phoenix Eternal + Hawkeye programs (fetched from mainnet when
//! `PHOENIX_MAINNET_BPF_PROGRAMS=1`). TETHERLINE is loaded as an extra program.

#![allow(clippy::result_large_err)] // LiteSVM's FailedTransactionMetadata is the API error type.

use std::path::{Path, PathBuf};

use litesvm::types::TransactionMetadata;
use phoenix_rise_ix::constants::PHOENIX_PROGRAM_ID;
use phoenix_rise_ix::delegate_trader::{DelegateTraderParams, create_delegate_trader_ix};
use phoenix_rise_litesvm_test::fixture::sdk_localnet_seed_bytes;
use phoenix_rise_litesvm_test::{
    FixtureActor, FixtureMarket, SdkLocalnetContext, SdkLocalnetProgram, SdkLocalnetProgramPaths,
    default_sdk_localnet_fixture, find_sdk_localnet_program_paths, mainnet_bpf_program_cache_dir,
    mainnet_bpf_programs_enabled, parse_pubkey, parse_pubkeys,
};
use solana_instruction::Instruction;
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;
use solana_transaction::Transaction;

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

/// Read-only preview of one `guarded_order` simulation.
pub struct SimulatedOrderPreview {
    /// Metadata (logs, return data, compute units) from the readonly run.
    pub meta: TransactionMetadata,
    /// Exact POST margin returned by a Hawkeye view executed in the same
    /// simulated transaction.
    pub margin: ViewMarginReturn,
    /// Exact POST position for the mandate asset.
    pub position: ViewAssetReturn,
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

/// Public path to the TETHERLINE SBF artifact used by the harness.
pub fn tetherline_program_so_path() -> PathBuf {
    program_so_path()
}

/// Resolve Phoenix/Ember/Hawkeye artifacts without fetching from RPC.
///
/// Explicit `RISE_SDK_LOCALNET_*_SO` paths win. Otherwise, the cached
/// mainnet artifacts fetched by the 14-test suite are used. The sandbox
/// runtime never fetches.
pub fn runtime_program_paths() -> Result<SdkLocalnetProgramPaths, String> {
    if !mainnet_bpf_programs_enabled()
        && let Some(paths) = find_sdk_localnet_program_paths()
    {
        return Ok(paths);
    }

    let cache = mainnet_bpf_program_cache_dir();
    let paths = SdkLocalnetProgramPaths {
        phoenix_eternal: cache.join("phoenix_eternal-mainnet.so"),
        ember: cache.join("phoenix_ember_program-mainnet.so"),
        hawkeye: Some(cache.join("phoenix_hawkeye-mainnet.so")),
        flight: None,
        flicker: None,
    };

    let required = [
        ("Phoenix Eternal", &paths.phoenix_eternal),
        ("Ember", &paths.ember),
        ("Hawkeye", paths.hawkeye.as_ref().expect("hawkeye path")),
    ];
    let missing: Vec<String> = required
        .iter()
        .filter(|(_, path)| !path.exists())
        .map(|(name, path)| format!("{name} ({})", path.display()))
        .collect();
    if !missing.is_empty() {
        return Err(format!(
            "missing cached Rise protocol artifacts: {}; run the 14-test LiteSVM suite once or set RISE_SDK_LOCALNET_*_SO",
            missing.join(", ")
        ));
    }
    Ok(paths)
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
    let program_paths = find_sdk_localnet_program_paths()?;
    setup_with_owner_and_paths(owner_name, program_paths)
}

/// Build a harness with explicit local protocol artifacts (no RPC fetch).
pub fn setup_with_owner_and_paths(
    owner_name: &str,
    program_paths: SdkLocalnetProgramPaths,
) -> Option<Harness> {
    let fixture = default_sdk_localnet_fixture().expect("default fixture should deserialize");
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

/// Build a harness for the real-venue regression suite.
///
/// # Panics
///
/// Panics when Phoenix Eternal, Ember, Hawkeye or the TETHERLINE SBF is
/// missing. Tests must fail rather than silently return success.
pub fn setup() -> Harness {
    setup_with_owner("taker0").unwrap_or_else(|| {
        panic!(
            "required Phoenix/Ember/Hawkeye artifacts are missing; run with \
             PHOENIX_MAINNET_BPF_PROGRAMS=1 after caching the mainnet BPFs, or set \
             RISE_SDK_LOCALNET_*_SO"
        )
    })
}

use borsh::BorshDeserialize;
use litesvm::types::FailedTransactionMetadata;
use phoenix_rise_ix::constants::PHOENIX_GLOBAL_CONFIGURATION;
use phoenix_rise_ix::hawkeye::{
    HawkeyeReturnData, HawkeyeTraderViewAccounts, ViewAssetReturn, ViewMarginReturn,
    create_hawkeye_view_margin_for_asset_ix, create_hawkeye_view_margin_ix,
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
        self.try_update_mandate(args).unwrap_or_else(|error| {
            panic!(
                "update-mandate failed: {:?}\n{}",
                error.err,
                error.meta.logs.join("\n")
            )
        })
    }

    pub fn try_update_mandate(
        &mut self,
        args: &UpdateMandateArgs,
    ) -> Result<TransactionMetadata, FailedTransactionMetadata> {
        let ix = build_update_mandate_ix(self.owner_key(), self.mandate_key(), args);
        self.context
            .try_send_instructions_with_metadata(with_budget(300_000, vec![ix]), &self.owner.seed)
    }

    pub fn close_mandate(&mut self) -> TransactionMetadata {
        self.try_close_mandate().unwrap_or_else(|error| {
            panic!(
                "close-mandate failed: {:?}\n{}",
                error.err,
                error.meta.logs.join("\n")
            )
        })
    }

    pub fn try_close_mandate(&mut self) -> Result<TransactionMetadata, FailedTransactionMetadata> {
        let ix = build_close_mandate_ix(self.owner_key(), self.mandate_key(), self.trader_key());
        self.context
            .try_send_instructions_with_metadata(with_budget(400_000, vec![ix]), &self.owner.seed)
    }

    pub fn margin(&mut self) -> ViewMarginReturn {
        let ix: Instruction = create_hawkeye_view_margin_ix(self.hawkeye_accounts()).into();
        let tx =
            self.context
                .send_instructions_with_metadata(vec![ix], "payer", "hawkeye-view-margin");
        match decode_hawkeye_return_data(&tx.return_data.data).expect("decode Hawkeye margin") {
            HawkeyeReturnData::Margin(margin) => margin,
            _ => panic!("expected Hawkeye margin return"),
        }
    }

    fn guarded_order_instruction(&self, agent: Pubkey, args: &GuardedOrderArgs) -> Instruction {
        build_guarded_order_ix(
            agent,
            self.trader_key(),
            self.perp_asset_map,
            self.orderbook,
            &self.global_trader_index,
            &self.active_trader_buffer,
            args,
        )
        .expect("build guarded order")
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
        let ix = self.guarded_order_instruction(agent, args);
        self.context
            .try_send_instructions_with_metadata(with_budget(200_000, vec![ix]), signer_seed)
    }

    /// Sign a transaction with the reconstructed agent key against the current
    /// LiteSVM blockhash.
    fn agent_transaction(&self, keypair: &Keypair, instructions: Vec<Instruction>) -> Transaction {
        Transaction::new_signed_with_payer(
            &instructions,
            Some(&self.agent),
            &[keypair],
            self.context.svm.latest_blockhash(),
        )
    }

    fn agent_keypair(&self) -> Keypair {
        let keypair = Keypair::new_from_array(sdk_localnet_seed_bytes(
            &self.context.fixture.keypair_base_seed,
            &self.agent_seed,
        ));
        assert_eq!(
            keypair.pubkey(),
            self.agent,
            "reconstructed agent key must match the harness agent"
        );
        keypair
    }

    /// Preview `guarded_order` without committing any account state.
    ///
    /// LiteSVM's `simulate_transaction` executes against a readonly view of the
    /// account store and returns preview accounts instead of syncing them back
    /// into the VM. We run the order twice, appending one Hawkeye view each
    /// time, so the response can carry the exact POST margin and position even
    /// though the session state is untouched.
    pub fn simulate_guarded_order(
        &mut self,
        args: &GuardedOrderArgs,
    ) -> Result<SimulatedOrderPreview, FailedTransactionMetadata> {
        let keypair = self.agent_keypair();
        let asset_id = self.mandate().asset_id;

        let mut order_with_margin = with_budget(
            400_000,
            vec![self.guarded_order_instruction(self.agent, args)],
        );
        order_with_margin.push(create_hawkeye_view_margin_ix(self.hawkeye_accounts()).into());
        let margin_info = self
            .context
            .svm
            .simulate_transaction(self.agent_transaction(&keypair, order_with_margin))?;
        let margin = match decode_hawkeye_return_data(&margin_info.meta.return_data.data)
            .expect("decode Hawkeye margin")
        {
            HawkeyeReturnData::Margin(margin) => margin,
            _ => panic!("expected Hawkeye margin return"),
        };

        let mut order_with_position = with_budget(
            400_000,
            vec![self.guarded_order_instruction(self.agent, args)],
        );
        order_with_position.push(
            create_hawkeye_view_margin_for_asset_ix(self.hawkeye_accounts(), asset_id).into(),
        );
        let position_info = self
            .context
            .svm
            .simulate_transaction(self.agent_transaction(&keypair, order_with_position))?;
        let position = match decode_hawkeye_return_data(&position_info.meta.return_data.data)
            .expect("decode Hawkeye position")
        {
            HawkeyeReturnData::Asset(asset) => asset,
            _ => panic!("expected Hawkeye asset return"),
        };

        Ok(SimulatedOrderPreview {
            meta: margin_info.meta,
            margin,
            position,
        })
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

    /// Current LiteSVM slot (the session warps to slot 200 on creation).
    pub fn current_slot(&self) -> u64 {
        self.context.svm.get_sysvar::<solana_clock::Clock>().slot
    }

    fn hawkeye_accounts(&self) -> HawkeyeTraderViewAccounts {
        HawkeyeTraderViewAccounts {
            phoenix_program_id: *PHOENIX_PROGRAM_ID,
            global_config: *PHOENIX_GLOBAL_CONFIGURATION,
            global_trader_index: self.global_trader_index.clone(),
            active_trader_buffer: self.active_trader_buffer.clone(),
            perp_asset_map: self.perp_asset_map,
            trader: self.trader_key(),
        }
    }

    /// Read the per-asset position via Hawkeye `ViewMarginForAsset`.
    pub fn position(&mut self, asset_id: u32) -> ViewAssetReturn {
        let ix: Instruction =
            create_hawkeye_view_margin_for_asset_ix(self.hawkeye_accounts(), asset_id).into();
        let tx = self.context.send_instructions_with_metadata(
            vec![ix],
            "payer",
            "hawkeye-view-margin-for-asset",
        );
        match decode_hawkeye_return_data(&tx.return_data.data).expect("decode Hawkeye position") {
            HawkeyeReturnData::Asset(asset) => asset,
            _ => panic!("expected Hawkeye asset return"),
        }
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
