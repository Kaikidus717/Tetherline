//! Session-scoped idempotency ledger for committing executions.
//!
//! `POST /place` requires a caller-supplied `Idempotency-Key`. The first
//! submission reserves the key, the authoritative result (committed or
//! rejected) is stored against it, and any retry with the same key and the same
//! normalized order replays that stored result instead of executing again.
//!
//! The ledger is in-memory and lifetime-bound to one sandbox session: a process
//! restart destroys the session and its ledger together. Exactly-once across
//! restarts would require durable storage; this module deliberately does not
//! claim that.

use std::collections::{HashMap, VecDeque};

use crate::dto::OrderResponse;
use crate::error::ApiError;

enum LedgerState {
    /// Reserved before execution, with no authoritative outcome yet.
    Pending,
    /// The authoritative response for this operation, replayed verbatim.
    Completed(Box<OrderResponse>),
}

struct LedgerEntry {
    fingerprint: String,
    state: LedgerState,
}

/// Result of reserving an operation id.
#[derive(Debug)]
pub enum Begin {
    /// The id is new (or evicted); the caller may execute, then must `complete`
    /// or `abandon` the reservation.
    Fresh,
    /// The same id and same normalized order already completed; replay this.
    Replay(Box<OrderResponse>),
}

pub struct OperationLedger {
    capacity: usize,
    entries: HashMap<String, LedgerEntry>,
    order: VecDeque<String>,
}

impl OperationLedger {
    pub fn new(capacity: usize) -> Self {
        Self {
            capacity: capacity.max(1),
            entries: HashMap::new(),
            order: VecDeque::new(),
        }
    }

    #[cfg(test)]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    /// Reserve an operation id before execution.
    ///
    /// - same id + same fingerprint + completed -> `Replay` (no execution)
    /// - same id + same fingerprint + pending -> `operation_in_progress`
    /// - same id + different fingerprint -> `idempotency_conflict`
    pub fn begin(&mut self, key: &str, fingerprint: &str) -> Result<Begin, ApiError> {
        if let Some(entry) = self.entries.get(key) {
            if entry.fingerprint != fingerprint {
                return Err(ApiError::idempotency_conflict(
                    "Idempotency-Key was already used for a different order payload; \
                     use a new operation id for a new intended order",
                ));
            }
            return match &entry.state {
                LedgerState::Completed(response) => Ok(Begin::Replay(response.clone())),
                LedgerState::Pending => Err(ApiError::operation_in_progress()),
            };
        }
        self.evict_until_below_capacity();
        self.order.push_back(key.to_string());
        self.entries.insert(
            key.to_string(),
            LedgerEntry {
                fingerprint: fingerprint.to_string(),
                state: LedgerState::Pending,
            },
        );
        Ok(Begin::Fresh)
    }

    /// Store the authoritative outcome. Must be called exactly once per `Fresh`.
    pub fn complete(&mut self, key: &str, response: OrderResponse) {
        if let Some(entry) = self.entries.get_mut(key) {
            entry.state = LedgerState::Completed(Box::new(response));
        }
    }

    /// Release a reservation that never produced an authoritative outcome
    /// (for example: the per-session place budget rejected the request before
    /// execution). A later retry with the same key may then execute.
    pub fn abandon(&mut self, key: &str) {
        self.entries.remove(key);
        self.order.retain(|existing| existing != key);
    }

    /// Rebuilding the VM invalidates every stored outcome, so reset clears the
    /// ledger rather than replaying results against fresh state.
    pub fn clear(&mut self) {
        self.entries.clear();
        self.order.clear();
    }

    /// Bounded retention: the oldest reserved operation is evicted when the
    /// ledger is full. Retention is per session and disappears with the VM.
    fn evict_until_below_capacity(&mut self) {
        while self.entries.len() >= self.capacity {
            let Some(oldest) = self.order.pop_front() else {
                self.entries.clear();
                return;
            };
            self.entries.remove(&oldest);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::dto::{ExecutionDto, MarginDto, OrderEchoDto, PositionDto, RefusalDto, StateDto};

    fn margin() -> MarginDto {
        MarginDto {
            position_count: 0,
            risk_state: 0,
            risk_tier: 0,
            is_liquidatable: false,
            collateral_quote_lots: "0".into(),
            effective_collateral_quote_lots: "0".into(),
            free_collateral_quote_lots: "0".into(),
            withdrawable_collateral_quote_lots: "0".into(),
            initial_margin_quote_lots: "0".into(),
            maintenance_margin_quote_lots: "0".into(),
            cancel_margin_quote_lots: "0".into(),
            backstop_margin_quote_lots: "0".into(),
            high_risk_margin_quote_lots: "0".into(),
            unrealized_pnl_quote_lots: "0".into(),
            discounted_unrealized_pnl_quote_lots: "0".into(),
            unsettled_funding_quote_lots: "0".into(),
        }
    }

    fn response() -> OrderResponse {
        OrderResponse {
            ok: true,
            session_id: "s-test".to_string(),
            execution: ExecutionDto::executed("sig".to_string(), 1),
            accepted: true,
            order: OrderEchoDto {
                side: "bid",
                num_base_lots: 1,
                price_in_ticks: 1,
                last_valid_slot: 0,
                match_limit: 0,
                min_base_lots_to_fill: 0,
            },
            pre: margin(),
            post: margin(),
            post_position: Option::<PositionDto>::None,
            fill: None,
            refusal: Option::<RefusalDto>::None,
            warning: None,
            state: StateDto {
                trader_bytes_unchanged: false,
                mandate_bytes_unchanged: false,
                position_unchanged: false,
                margin_unchanged: false,
                mandate_counters_unchanged: false,
                orders_used_before: "0".into(),
                orders_used_after: "1".into(),
                last_order_slot_before: "0".into(),
                last_order_slot_after: "1".into(),
                paused: false,
            },
            logs: Vec::new(),
        }
    }

    #[test]
    fn first_submission_reserves_and_completed_replays() {
        let mut ledger = OperationLedger::new(8);
        assert!(matches!(
            ledger.begin("op-1", "bid|1").unwrap(),
            Begin::Fresh
        ));
        assert!(matches!(
            ledger.begin("op-1", "bid|1"),
            Err(ApiError {
                code: "operation_in_progress",
                ..
            })
        ));
        ledger.complete("op-1", response());
        match ledger.begin("op-1", "bid|1").unwrap() {
            Begin::Replay(stored) => {
                assert_eq!(stored.execution.signature.as_deref(), Some("sig"));
            }
            Begin::Fresh => panic!("completed operation must replay, not execute"),
        }
    }

    #[test]
    fn same_key_with_different_payload_is_a_conflict() {
        let mut ledger = OperationLedger::new(8);
        ledger.begin("op-1", "bid|1").unwrap();
        ledger.complete("op-1", response());
        let error = ledger.begin("op-1", "bid|2").unwrap_err();
        assert_eq!(error.code, "idempotency_conflict");
        assert_eq!(error.status, axum::http::StatusCode::CONFLICT);
    }

    #[test]
    fn abandoned_reservation_can_execute_again() {
        let mut ledger = OperationLedger::new(8);
        ledger.begin("op-1", "bid|1").unwrap();
        ledger.abandon("op-1");
        assert!(matches!(
            ledger.begin("op-1", "bid|1").unwrap(),
            Begin::Fresh
        ));
    }

    #[test]
    fn capacity_evicts_oldest_first() {
        let mut ledger = OperationLedger::new(2);
        ledger.begin("a", "x").unwrap();
        ledger.complete("a", response());
        ledger.begin("b", "x").unwrap();
        ledger.complete("b", response());
        assert!(
            matches!(ledger.begin("b", "x").unwrap(), Begin::Replay(_)),
            "the newest operation is retained while under capacity"
        );
        ledger.begin("c", "x").unwrap();
        assert_eq!(ledger.len(), 2);
        assert!(
            matches!(ledger.begin("a", "x").unwrap(), Begin::Fresh),
            "the oldest operation is evicted once capacity is exceeded"
        );
    }

    #[test]
    fn clear_forgets_every_operation() {
        let mut ledger = OperationLedger::new(8);
        ledger.begin("op-1", "x").unwrap();
        ledger.complete("op-1", response());
        ledger.clear();
        assert_eq!(ledger.len(), 0);
        assert!(matches!(ledger.begin("op-1", "x").unwrap(), Begin::Fresh));
    }
}
