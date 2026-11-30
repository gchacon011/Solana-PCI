pub mod constants;
pub mod error;
pub mod instructions;
pub mod pos;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use pos::*;
pub use state::*;

declare_id!("GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX");

#[program]
pub mod solana_pci {
    use super::*;

    // Retained starter instructions; remove them after the PCI program has
    // replaced the counter scaffold and the migration is tested.
    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        crate::instructions::initialize::handle_initialize(ctx)
    }

    pub fn increment(ctx: Context<Increment>) -> Result<()> {
        crate::instructions::increment::handle_increment(ctx)
    }

    pub fn create_job(
        ctx: Context<CreateJob>,
        job_id: u64,
        interval_seconds: u64,
        first_run_at: i64,
    ) -> Result<()> {
        crate::instructions::create_job::handle_create_job(
            ctx,
            job_id,
            interval_seconds,
            first_run_at,
        )
    }

    pub fn execute_job(ctx: Context<ExecuteJob>) -> Result<()> {
        crate::instructions::execute_job::handle_execute_job(ctx)
    }

    pub fn set_job_paused(ctx: Context<SetJobPaused>, paused: bool) -> Result<()> {
        crate::instructions::set_job_paused::handle_set_job_paused(ctx, paused)
    }

    pub fn create_store(ctx: Context<CreateStore>, name: String, currency: String) -> Result<()> {
        crate::pos::handle_create_store(ctx, name, currency)
    }

    pub fn create_product(
        ctx: Context<CreateProduct>,
        product_id: u64,
        name: String,
        price_minor: u64,
        initial_stock: u64,
    ) -> Result<()> {
        crate::pos::handle_create_product(ctx, product_id, name, price_minor, initial_stock)
    }

    pub fn update_product(
        ctx: Context<UpdateProduct>,
        name: String,
        price_minor: u64,
        active: bool,
    ) -> Result<()> {
        crate::pos::handle_update_product(ctx, name, price_minor, active)
    }

    pub fn restock_product(ctx: Context<RestockProduct>, quantity: u64) -> Result<()> {
        crate::pos::handle_restock_product(ctx, quantity)
    }

    pub fn create_customer(
        ctx: Context<CreateCustomer>,
        wallet: Pubkey,
        display_name: String,
    ) -> Result<()> {
        crate::pos::handle_create_customer(ctx, wallet, display_name)
    }

    pub fn remove_customer(ctx: Context<RemoveCustomer>) -> Result<()> {
        crate::pos::handle_remove_customer(ctx)
    }

    pub fn record_sale(ctx: Context<RecordSale>, sale_id: u64, quantity: u64) -> Result<()> {
        crate::pos::handle_record_sale(ctx, sale_id, quantity)
    }
}
