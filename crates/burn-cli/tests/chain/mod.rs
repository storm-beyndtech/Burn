//! A made-up chain that answers JSON-RPC as a node does, for the window tests: slots that were
//! skipped, blocks the node lost, and reads that fail.

use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;
use std::pin::pin;
use std::rc::Rc;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::Transport;
use burn_core::receipt::{Json, parse};

const MAINNET: &str = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

pub struct Block {
    pub parent: u64,
    pub time: i64,
    pub payments: Vec<(&'static str, &'static str, u64)>,
}

#[derive(Default)]
pub struct Node {
    pub blocks: BTreeMap<u64, Block>,
    /// Blocks the node's list leaves out, though it can serve them.
    pub unlisted: BTreeSet<u64>,
    /// Blocks the node lost: it answers as it does for a skipped slot.
    pub lost: BTreeSet<u64>,
    /// How many more times a whole-block read of a slot fails.
    pub failing: RefCell<BTreeMap<u64, u32>>,
    /// Whether answers carry a field another version of the node would leave out.
    pub wordy: bool,
    /// Every request: the method and its first parameter.
    pub asked: RefCell<Vec<(String, u64)>>,
}

impl Node {
    /// How many whole blocks were asked for, and which.
    pub fn whole_blocks(&self) -> Vec<u64> {
        let asked = self.asked.borrow();
        let whole = asked.iter().filter(|(method, _)| method == "whole");
        whole.map(|(_, slot)| *slot).collect()
    }

    fn block(&self, slot: u64, whole: bool) -> String {
        let block = &self.blocks[&slot];
        let transactions: Vec<String> = block
            .payments
            .iter()
            .enumerate()
            .map(|(i, (from, to, lamports))| {
                let extra = if self.wordy { r#""costUnits":7,"# } else { "" };
                let before = 1_000_000_000;
                format!(
                    r#"{{"meta":{{{extra}"err":null,"fee":5000,"innerInstructions":[],"preBalances":[{before},0],"postBalances":[{},{lamports}],"preTokenBalances":[],"postTokenBalances":[]}},"transaction":{{"signatures":["sig{slot}x{i}"],"message":{{"accountKeys":[{{"pubkey":"{from}","signer":true}},{{"pubkey":"{to}","signer":false}}],"instructions":[{{"program":"system","programId":"11111111111111111111111111111111","parsed":{{"type":"transfer","info":{{"source":"{from}","destination":"{to}","lamports":{lamports}}}}}}}]}}}},"version":"legacy"}}"#,
                    before - 5000 - lamports,
                )
            })
            .collect();
        let list = if whole {
            format!(r#","transactions":[{}]"#, transactions.join(","))
        } else {
            String::new()
        };
        format!(
            r#"{{"blockTime":{},"blockhash":"hash{slot}","parentSlot":{},"previousBlockhash":"hash{}"{list}}}"#,
            block.time, block.parent, block.parent
        )
    }

    fn answer(&self, method: &str, params: &[Json]) -> Result<Result<String, String>, String> {
        let number = |i: usize| match params.get(i) {
            Some(Json::Number(n)) => n.parse::<u64>().unwrap(),
            _ => 0,
        };
        let slot = number(0);
        let whole = matches!(params.get(1), Some(Json::Object(config))
            if config.get("transactionDetails") == Some(&Json::String("full".into())));
        let name = if whole { "whole" } else { method };
        self.asked.borrow_mut().push((name.into(), slot));
        let listed = |from: u64, to: u64| {
            let slots = self.blocks.range(from..=to).map(|(slot, _)| *slot);
            slots.filter(|s| !self.unlisted.contains(s) && !self.lost.contains(s))
        };
        let written = |slots: Vec<u64>| {
            let slots: Vec<String> = slots.iter().map(u64::to_string).collect();
            format!("[{}]", slots.join(","))
        };
        Ok(Ok(match method {
            "getGenesisHash" => format!("\"{MAINNET}\""),
            "getSlot" => self.blocks.keys().next_back().unwrap().to_string(),
            "getBlocks" => written(listed(slot, number(1)).collect()),
            "getBlocksWithLimit" => written(
                listed(slot, u64::MAX)
                    .take(usize::try_from(number(1)).unwrap())
                    .collect(),
            ),
            "getBlock" => {
                if whole
                    && let Some(left) = self.failing.borrow_mut().get_mut(&slot)
                    && *left > 0
                {
                    *left -= 1;
                    return Err("the endpoint answered HTTP 502".into());
                }
                if !self.blocks.contains_key(&slot) || self.lost.contains(&slot) {
                    return Ok(Err(format!(
                        r#"{{"code":-32009,"message":"Slot {slot} was skipped, or missing in long-term storage; key=SECRET"}}"#
                    )));
                }
                self.block(slot, whole)
            }
            other => panic!("the node doesn't know {other}"),
        }))
    }
}

/// A node shared between the test and the adapter that reads it.
#[derive(Clone)]
pub struct Wire(pub Rc<Node>);

impl Transport for Wire {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let Ok(Json::Object(request)) = parse(body) else {
            panic!("not a request")
        };
        let (Some(Json::String(method)), Some(Json::Array(params))) =
            (request.get("method"), request.get("params"))
        else {
            panic!("not a request")
        };
        let answer = match self.0.answer(method, params)? {
            Ok(result) => format!(r#"{{"jsonrpc":"2.0","id":1,"result":{result}}}"#),
            Err(error) => format!(r#"{{"jsonrpc":"2.0","id":1,"error":{error}}}"#),
        };
        Ok(answer.into_bytes())
    }
}

pub fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("the made-up node never waits"),
    }
}

pub fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-windows-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

/// Slots 1 to 2000, five to every two seconds from [`START`], after a first block at slot 0. Every slot ending in 7 was skipped,
/// and so were 1000 to 1009. Each block holds one payment of its slot's number.
pub const START: i64 = 1_800_000_000;

pub fn node() -> Node {
    let mut node = Node::default();
    let first = Block {
        parent: 0,
        time: START - 1,
        payments: Vec::new(),
    };
    node.blocks.insert(0, first);
    let mut parent = 0;
    for slot in 1..=2000 {
        if slot % 10 == 7 || (1000..1010).contains(&slot) {
            continue;
        }
        let time = START + i64::try_from(slot * 2 / 5).unwrap();
        let payments = vec![("payer", "payee", slot)];
        node.blocks.insert(
            slot,
            Block {
                parent,
                time,
                payments,
            },
        );
        parent = slot;
    }
    node
}
