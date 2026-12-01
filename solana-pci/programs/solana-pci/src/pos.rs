use anchor_lang::prelude::*;

use crate::{
    constants::{CUSTOMER_SEED, PRODUCT_SEED, SALE_SEED, STORE_SEED},
    error::ErrorCode,
    state::{Customer, Product, Sale, Store},
};

fn validate_name(name: &str) -> Result<()> {
    require!(
        !name.trim().is_empty() && name.as_bytes().len() <= 32,
        ErrorCode::InvalidName
    );
    Ok(())
}

#[derive(Accounts)]
pub struct CreateStore<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Store::INIT_SPACE,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump
    )]
    pub store: Account<'info, Store>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_store(
    ctx: Context<CreateStore>,
    name: String,
    currency: String,
) -> Result<()> {
    validate_name(&name)?;
    require!(
        currency.len() == 3 && currency.bytes().all(|byte| byte.is_ascii_uppercase()),
        ErrorCode::InvalidCurrency
    );

    let store = &mut ctx.accounts.store;
    store.authority = ctx.accounts.authority.key();
    store.name = name;
    store.currency = currency;
    store.product_count = 0;
    store.sales_count = 0;
    store.bump = ctx.bumps.store;

    emit!(StoreCreated {
        store: store.key(),
        authority: store.authority,
    });
    Ok(())
}

#[derive(Accounts)]
#[instruction(product_id: u64)]
pub struct CreateProduct<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        mut,
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        init,
        payer = authority,
        space = 8 + Product::INIT_SPACE,
        seeds = [PRODUCT_SEED, store.key().as_ref(), &product_id.to_le_bytes()],
        bump
    )]
    pub product: Account<'info, Product>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_product(
    ctx: Context<CreateProduct>,
    product_id: u64,
    name: String,
    price_minor: u64,
    initial_stock: u64,
) -> Result<()> {
    validate_name(&name)?;
    require!(price_minor > 0, ErrorCode::InvalidPrice);
    let next_product_count = ctx
        .accounts
        .store
        .product_count
        .checked_add(1)
        .ok_or_else(|| error!(ErrorCode::ProductCounterOverflow))?;

    let product = &mut ctx.accounts.product;
    product.store = ctx.accounts.store.key();
    product.product_id = product_id;
    product.name = name;
    product.price_minor = price_minor;
    product.stock = initial_stock;
    product.active = true;
    product.bump = ctx.bumps.product;
    ctx.accounts.store.product_count = next_product_count;

    emit!(ProductCreated {
        store: product.store,
        product: product.key(),
        product_id,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateProduct<'info> {
    pub authority: Signer<'info>,
    #[account(
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        mut,
        has_one = store,
        seeds = [PRODUCT_SEED, store.key().as_ref(), &product.product_id.to_le_bytes()],
        bump = product.bump
    )]
    pub product: Account<'info, Product>,
}

pub fn handle_update_product(
    ctx: Context<UpdateProduct>,
    name: String,
    price_minor: u64,
    active: bool,
) -> Result<()> {
    validate_name(&name)?;
    require!(price_minor > 0, ErrorCode::InvalidPrice);

    let product = &mut ctx.accounts.product;
    product.name = name;
    product.price_minor = price_minor;
    product.active = active;

    emit!(ProductUpdated {
        store: product.store,
        product: product.key(),
        product_id: product.product_id,
        active,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct RestockProduct<'info> {
    pub authority: Signer<'info>,
    #[account(
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        mut,
        has_one = store,
        seeds = [PRODUCT_SEED, store.key().as_ref(), &product.product_id.to_le_bytes()],
        bump = product.bump
    )]
    pub product: Account<'info, Product>,
}

pub fn handle_restock_product(ctx: Context<RestockProduct>, quantity: u64) -> Result<()> {
    require!(quantity > 0, ErrorCode::InvalidQuantity);
    let product = &mut ctx.accounts.product;
    let new_stock = product
        .stock
        .checked_add(quantity)
        .ok_or_else(|| error!(ErrorCode::PosArithmeticOverflow))?;
    product.stock = new_stock;

    emit!(ProductRestocked {
        store: product.store,
        product: product.key(),
        product_id: product.product_id,
        quantity,
        stock: new_stock,
    });
    Ok(())
}

#[derive(Accounts)]
#[instruction(wallet: Pubkey)]
pub struct CreateCustomer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        init,
        payer = authority,
        space = 8 + Customer::INIT_SPACE,
        seeds = [CUSTOMER_SEED, store.key().as_ref(), wallet.as_ref()],
        bump
    )]
    pub customer: Account<'info, Customer>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_customer(
    ctx: Context<CreateCustomer>,
    wallet: Pubkey,
    display_name: String,
) -> Result<()> {
    validate_name(&display_name)?;
    let customer = &mut ctx.accounts.customer;
    customer.store = ctx.accounts.store.key();
    customer.wallet = wallet;
    customer.display_name = display_name;
    customer.bump = ctx.bumps.customer;

    emit!(CustomerCreated {
        store: customer.store,
        customer: customer.key(),
        wallet,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct RemoveCustomer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        mut,
        close = authority,
        has_one = store,
        seeds = [CUSTOMER_SEED, store.key().as_ref(), customer.wallet.as_ref()],
        bump = customer.bump
    )]
    pub customer: Account<'info, Customer>,
}

pub fn handle_remove_customer(ctx: Context<RemoveCustomer>) -> Result<()> {
    emit!(CustomerRemoved {
        store: ctx.accounts.store.key(),
        wallet: ctx.accounts.customer.wallet,
    });
    Ok(())
}

#[derive(Accounts)]
#[instruction(sale_id: u64)]
pub struct RecordSale<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        mut,
        has_one = authority,
        seeds = [STORE_SEED, authority.key().as_ref()],
        bump = store.bump
    )]
    pub store: Account<'info, Store>,
    #[account(
        mut,
        has_one = store,
        seeds = [PRODUCT_SEED, store.key().as_ref(), &product.product_id.to_le_bytes()],
        bump = product.bump
    )]
    pub product: Account<'info, Product>,
    #[account(
        has_one = store,
        seeds = [CUSTOMER_SEED, store.key().as_ref(), customer.wallet.as_ref()],
        bump = customer.bump
    )]
    pub customer: Account<'info, Customer>,
    #[account(
        init,
        payer = authority,
        space = 8 + Sale::INIT_SPACE,
        seeds = [SALE_SEED, store.key().as_ref(), &sale_id.to_le_bytes()],
        bump
    )]
    pub sale: Account<'info, Sale>,
    pub system_program: Program<'info, System>,
}

pub fn handle_record_sale(ctx: Context<RecordSale>, sale_id: u64, quantity: u64) -> Result<()> {
    require!(quantity > 0, ErrorCode::InvalidQuantity);
    let product = &ctx.accounts.product;
    require!(product.active, ErrorCode::ProductInactive);
    require!(product.stock >= quantity, ErrorCode::InsufficientStock);

    let unit_price_minor = product.price_minor;
    let total_minor = unit_price_minor
        .checked_mul(quantity)
        .ok_or_else(|| error!(ErrorCode::PosArithmeticOverflow))?;
    let new_sales_count = ctx
        .accounts
        .store
        .sales_count
        .checked_add(1)
        .ok_or_else(|| error!(ErrorCode::SalesCounterOverflow))?;
    let sold_at = Clock::get()?.unix_timestamp;

    let product = &mut ctx.accounts.product;
    product.stock = product
        .stock
        .checked_sub(quantity)
        .ok_or_else(|| error!(ErrorCode::InsufficientStock))?;

    let sale = &mut ctx.accounts.sale;
    sale.store = ctx.accounts.store.key();
    sale.product = product.key();
    sale.customer = ctx.accounts.customer.wallet;
    sale.sale_id = sale_id;
    sale.quantity = quantity;
    sale.unit_price_minor = unit_price_minor;
    sale.total_minor = total_minor;
    sale.sold_at = sold_at;
    sale.bump = ctx.bumps.sale;
    ctx.accounts.store.sales_count = new_sales_count;

    emit!(SaleRecorded {
        store: sale.store,
        sale: sale.key(),
        sale_id,
        product: sale.product,
        customer: sale.customer,
        quantity,
        total_minor,
    });
    Ok(())
}

#[event]
pub struct StoreCreated {
    pub store: Pubkey,
    pub authority: Pubkey,
}

#[event]
pub struct ProductCreated {
    pub store: Pubkey,
    pub product: Pubkey,
    pub product_id: u64,
}

#[event]
pub struct ProductUpdated {
    pub store: Pubkey,
    pub product: Pubkey,
    pub product_id: u64,
    pub active: bool,
}

#[event]
pub struct ProductRestocked {
    pub store: Pubkey,
    pub product: Pubkey,
    pub product_id: u64,
    pub quantity: u64,
    pub stock: u64,
}

#[event]
pub struct CustomerCreated {
    pub store: Pubkey,
    pub customer: Pubkey,
    pub wallet: Pubkey,
}

#[event]
pub struct CustomerRemoved {
    pub store: Pubkey,
    pub wallet: Pubkey,
}

#[event]
pub struct SaleRecorded {
    pub store: Pubkey,
    pub sale: Pubkey,
    pub sale_id: u64,
    pub product: Pubkey,
    pub customer: Pubkey,
    pub quantity: u64,
    pub total_minor: u64,
}
