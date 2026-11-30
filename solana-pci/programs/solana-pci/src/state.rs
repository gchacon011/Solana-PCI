use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Counter {
    pub count: u64,
    pub authority: Pubkey,
}

/// Authoritative on-chain state for one recurring PCI job.
///
/// The off-chain scheduler only triggers transactions. The program validates
/// timing and state transitions against this account before recording a run.
#[account]
#[derive(InitSpace)]
pub struct Job {
    pub authority: Pubkey,
    pub job_id: u64,
    pub interval_seconds: u64,
    pub next_run_at: i64,
    pub last_run_at: i64,
    pub execution_count: u64,
    pub paused: bool,
    pub bump: u8,
}

/// A shop owned by one wallet. Prices are stored in the currency's minor unit
/// (for example, cents for MXN); the program records sales but does not move
/// funds.
#[account]
#[derive(InitSpace)]
pub struct Store {
    pub authority: Pubkey,
    #[max_len(32)]
    pub name: String,
    #[max_len(3)]
    pub currency: String,
    pub product_count: u64,
    pub sales_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Product {
    pub store: Pubkey,
    pub product_id: u64,
    #[max_len(32)]
    pub name: String,
    pub price_minor: u64,
    pub stock: u64,
    pub active: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Customer {
    pub store: Pubkey,
    pub wallet: Pubkey,
    #[max_len(32)]
    pub display_name: String,
    pub bump: u8,
}

/// Immutable sales receipt. The customer wallet is kept as a public key so
/// the receipt remains readable if the customer's profile is later closed.
#[account]
#[derive(InitSpace)]
pub struct Sale {
    pub store: Pubkey,
    pub product: Pubkey,
    pub customer: Pubkey,
    pub sale_id: u64,
    pub quantity: u64,
    pub unit_price_minor: u64,
    pub total_minor: u64,
    pub sold_at: i64,
    pub bump: u8,
}
