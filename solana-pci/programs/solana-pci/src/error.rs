use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Only the counter authority can update this counter")]
    Unauthorized,
    #[msg("Counter has reached the maximum value")]
    CounterOverflow,
    #[msg("The job interval must be greater than zero")]
    InvalidInterval,
    #[msg("The first execution time cannot be in the past")]
    FirstRunInPast,
    #[msg("The job is not due yet")]
    JobNotDue,
    #[msg("The job is paused")]
    JobPaused,
    #[msg("The scheduled timestamp is outside the supported range")]
    TimestampOverflow,
    #[msg("The job execution counter overflowed")]
    ExecutionCounterOverflow,
    #[msg("The name must contain between 1 and 32 UTF-8 bytes")]
    InvalidName,
    #[msg("Currency must be a three-letter uppercase code")]
    InvalidCurrency,
    #[msg("Price must be greater than zero")]
    InvalidPrice,
    #[msg("Quantity must be greater than zero")]
    InvalidQuantity,
    #[msg("There is not enough stock to complete this sale")]
    InsufficientStock,
    #[msg("This product is inactive")]
    ProductInactive,
    #[msg("POS arithmetic overflow")]
    PosArithmeticOverflow,
    #[msg("The store product counter overflowed")]
    ProductCounterOverflow,
    #[msg("The store sales counter overflowed")]
    SalesCounterOverflow,
}
