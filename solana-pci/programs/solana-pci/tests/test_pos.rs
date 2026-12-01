use anchor_lang::{
    prelude::Pubkey,
    solana_program::{instruction::Instruction, system_program},
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;

const LAMPORTS: u64 = 2_000_000_000;

fn setup_svm() -> (LiteSVM, Keypair, Keypair) {
    let program_id = solana_pci::id();
    let mut svm = LiteSVM::new();
    let program_bytes = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/solana_pci.so"
    ));
    svm.add_program(program_id, program_bytes).unwrap();

    let authority = Keypair::new();
    let other = Keypair::new();
    svm.airdrop(&authority.pubkey(), LAMPORTS).unwrap();
    svm.airdrop(&other.pubkey(), LAMPORTS).unwrap();
    (svm, authority, other)
}

fn submit(svm: &mut LiteSVM, payer: &Keypair, instruction: Instruction) -> bool {
    svm.expire_blockhash();
    let blockhash = svm.latest_blockhash();
    let message = Message::new_with_blockhash(&[instruction], Some(&payer.pubkey()), &blockhash);
    let transaction =
        VersionedTransaction::try_new(VersionedMessage::Legacy(message), &[payer]).unwrap();
    svm.send_transaction(transaction).is_ok()
}

fn store_address(authority: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[solana_pci::constants::STORE_SEED, authority.as_ref()],
        &solana_pci::id(),
    )
    .0
}

fn product_address(store: &Pubkey, product_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[
            solana_pci::constants::PRODUCT_SEED,
            store.as_ref(),
            &product_id.to_le_bytes(),
        ],
        &solana_pci::id(),
    )
    .0
}

fn customer_address(store: &Pubkey, wallet: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[
            solana_pci::constants::CUSTOMER_SEED,
            store.as_ref(),
            wallet.as_ref(),
        ],
        &solana_pci::id(),
    )
    .0
}

fn sale_address(store: &Pubkey, sale_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[
            solana_pci::constants::SALE_SEED,
            store.as_ref(),
            &sale_id.to_le_bytes(),
        ],
        &solana_pci::id(),
    )
    .0
}

fn create_store_instruction(authority: &Keypair, store: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::CreateStore {
            name: "Tienda Violeta".to_string(),
            currency: "MXN".to_string(),
        }
        .data(),
        solana_pci::accounts::CreateStore {
            authority: authority.pubkey(),
            store,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn create_product_instruction(
    authority: &Keypair,
    store: Pubkey,
    product_id: u64,
    name: &str,
    price_minor: u64,
    initial_stock: u64,
) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::CreateProduct {
            product_id,
            name: name.to_string(),
            price_minor,
            initial_stock,
        }
        .data(),
        solana_pci::accounts::CreateProduct {
            authority: authority.pubkey(),
            store,
            product: product_address(&store, product_id),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn create_customer_instruction(authority: &Keypair, store: Pubkey, wallet: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::CreateCustomer {
            wallet,
            display_name: "Cliente Uno".to_string(),
        }
        .data(),
        solana_pci::accounts::CreateCustomer {
            authority: authority.pubkey(),
            store,
            customer: customer_address(&store, &wallet),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn restock_instruction(
    authority: &Keypair,
    store: Pubkey,
    product: Pubkey,
    quantity: u64,
) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::RestockProduct { quantity }.data(),
        solana_pci::accounts::RestockProduct {
            authority: authority.pubkey(),
            store,
            product,
        }
        .to_account_metas(None),
    )
}

fn update_product_instruction(
    authority: &Keypair,
    store: Pubkey,
    product: Pubkey,
    active: bool,
) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::UpdateProduct {
            name: "Cafe de Chiapas".to_string(),
            price_minor: 300,
            active,
        }
        .data(),
        solana_pci::accounts::UpdateProduct {
            authority: authority.pubkey(),
            store,
            product,
        }
        .to_account_metas(None),
    )
}

fn record_sale_instruction(
    authority: &Keypair,
    store: Pubkey,
    product: Pubkey,
    customer: Pubkey,
    sale_id: u64,
    quantity: u64,
) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::RecordSale { sale_id, quantity }.data(),
        solana_pci::accounts::RecordSale {
            authority: authority.pubkey(),
            store,
            product,
            customer,
            sale: sale_address(&store, sale_id),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn remove_customer_instruction(
    authority: &Keypair,
    store: Pubkey,
    customer: Pubkey,
) -> Instruction {
    Instruction::new_with_bytes(
        solana_pci::id(),
        &solana_pci::instruction::RemoveCustomer {}.data(),
        solana_pci::accounts::RemoveCustomer {
            authority: authority.pubkey(),
            store,
            customer,
        }
        .to_account_metas(None),
    )
}

fn load_store(svm: &LiteSVM, address: &Pubkey) -> solana_pci::state::Store {
    let account = svm.get_account(address).expect("store account must exist");
    let mut data: &[u8] = &account.data;
    solana_pci::state::Store::try_deserialize(&mut data).unwrap()
}

fn load_product(svm: &LiteSVM, address: &Pubkey) -> solana_pci::state::Product {
    let account = svm
        .get_account(address)
        .expect("product account must exist");
    let mut data: &[u8] = &account.data;
    solana_pci::state::Product::try_deserialize(&mut data).unwrap()
}

fn load_sale(svm: &LiteSVM, address: &Pubkey) -> solana_pci::state::Sale {
    let account = svm.get_account(address).expect("sale account must exist");
    let mut data: &[u8] = &account.data;
    solana_pci::state::Sale::try_deserialize(&mut data).unwrap()
}

#[test]
fn test_pos_inventory_sale_and_restock_lifecycle() {
    let (mut svm, authority, _) = setup_svm();
    let store = store_address(&authority.pubkey());
    assert!(submit(
        &mut svm,
        &authority,
        create_store_instruction(&authority, store)
    ));
    assert_eq!(load_store(&svm, &store).currency, "MXN");

    let product_id = 7;
    let product = product_address(&store, product_id);
    assert!(submit(
        &mut svm,
        &authority,
        create_product_instruction(&authority, store, product_id, "Cafe", 250, 10)
    ));

    let customer_wallet = Pubkey::new_unique();
    let customer = customer_address(&store, &customer_wallet);
    assert!(submit(
        &mut svm,
        &authority,
        create_customer_instruction(&authority, store, customer_wallet)
    ));

    let sale_id = 1;
    assert!(submit(
        &mut svm,
        &authority,
        record_sale_instruction(&authority, store, product, customer, sale_id, 3)
    ));
    let sold_product = load_product(&svm, &product);
    assert_eq!(sold_product.stock, 7);
    let sale = load_sale(&svm, &sale_address(&store, sale_id));
    assert_eq!(sale.customer, customer_wallet);
    assert_eq!(sale.quantity, 3);
    assert_eq!(sale.unit_price_minor, 250);
    assert_eq!(sale.total_minor, 750);
    assert_eq!(load_store(&svm, &store).sales_count, 1);

    assert!(submit(
        &mut svm,
        &authority,
        restock_instruction(&authority, store, product, 5)
    ));
    assert_eq!(load_product(&svm, &product).stock, 12);
}

#[test]
fn test_sale_rejects_insufficient_stock_and_inactive_product() {
    let (mut svm, authority, _) = setup_svm();
    let store = store_address(&authority.pubkey());
    let product_id = 8;
    let product = product_address(&store, product_id);
    let customer_wallet = Pubkey::new_unique();
    let customer = customer_address(&store, &customer_wallet);

    assert!(submit(
        &mut svm,
        &authority,
        create_store_instruction(&authority, store)
    ));
    assert!(submit(
        &mut svm,
        &authority,
        create_product_instruction(&authority, store, product_id, "Te", 180, 2)
    ));
    assert!(submit(
        &mut svm,
        &authority,
        create_customer_instruction(&authority, store, customer_wallet)
    ));

    assert!(!submit(
        &mut svm,
        &authority,
        record_sale_instruction(&authority, store, product, customer, 2, 3)
    ));
    assert_eq!(load_product(&svm, &product).stock, 2);
    assert_eq!(load_store(&svm, &store).sales_count, 0);

    assert!(submit(
        &mut svm,
        &authority,
        update_product_instruction(&authority, store, product, false)
    ));
    assert!(!submit(
        &mut svm,
        &authority,
        record_sale_instruction(&authority, store, product, customer, 3, 1)
    ));
    assert_eq!(load_product(&svm, &product).stock, 2);
    assert_eq!(load_store(&svm, &store).sales_count, 0);
}

#[test]
fn test_inventory_and_customer_removal_require_store_authority() {
    let (mut svm, authority, other) = setup_svm();
    let store = store_address(&authority.pubkey());
    let product_id = 9;
    let product = product_address(&store, product_id);
    let customer_wallet = Pubkey::new_unique();
    let customer = customer_address(&store, &customer_wallet);

    assert!(submit(
        &mut svm,
        &authority,
        create_store_instruction(&authority, store)
    ));
    assert!(submit(
        &mut svm,
        &authority,
        create_product_instruction(&authority, store, product_id, "Pan", 100, 4)
    ));
    assert!(submit(
        &mut svm,
        &authority,
        create_customer_instruction(&authority, store, customer_wallet)
    ));

    assert!(!submit(
        &mut svm,
        &other,
        restock_instruction(&other, store, product, 10)
    ));
    assert_eq!(load_product(&svm, &product).stock, 4);

    assert!(!submit(
        &mut svm,
        &other,
        remove_customer_instruction(&other, store, customer)
    ));
    assert!(svm.get_account(&customer).is_some());

    assert!(submit(
        &mut svm,
        &authority,
        remove_customer_instruction(&authority, store, customer)
    ));
    assert!(svm.get_account(&customer).is_none());
}
