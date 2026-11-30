use anchor_lang::prelude::*;

#[constant]
pub const COUNTER_SEED: &[u8] = b"counter";

#[constant]
pub const JOB_SEED: &[u8] = b"job";

pub const STORE_SEED: &[u8] = b"store";
pub const PRODUCT_SEED: &[u8] = b"product";
pub const CUSTOMER_SEED: &[u8] = b"customer";
pub const SALE_SEED: &[u8] = b"sale";

#[constant]
pub const HELLO_WORLD_LAMPORTS: u64 = 1;

#[constant]
pub const MAX_COUNT: u64 = 10;
