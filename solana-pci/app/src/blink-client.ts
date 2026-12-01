import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import type { TransactionInstruction } from "@solana/web3.js";
import "./style.css";

type WalletProvider = {
  publicKey: PublicKey | null;
  connect(): Promise<unknown>;
  signTransaction(transaction: Transaction): Promise<Transaction>;
  isSolflare?: boolean;
};
type WindowWithWallets = Window & { solflare?: WalletProvider; solana?: WalletProvider };
type Offer = {
  title: string; description: string; label: string; programId: string; authority: string;
  store: string; product: string; customer: string; sale: string; saleId: string;
  productId: string; quantity: string; unitPriceMinor: string; totalMinor: string; currency: string; stock: string;
};
type ApiResponse = { type?: string; transaction?: string; message?: string; lastValidBlockHeight?: number };
type PosStatus = { saleExists: boolean; stock: string; sale: null | { saleId: string; quantity: string; totalMinor: string } };

const apiPath = "/api/actions/venta-rapida";
const connection = new Connection("https://api.devnet.solana.com", "confirmed");
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = byId<HTMLParagraphElement>("status");
const connectButton = byId<HTMLButtonElement>("connect");
const submitButton = byId<HTMLButtonElement>("submit");
let offer: Offer | undefined;
let wallet: WalletProvider | undefined;

function message(text: string, failure = false): void {
  status.textContent = text;
  status.classList.toggle("failure", failure);
}

function getWallet(): WalletProvider | undefined {
  const host = window as WindowWithWallets;
  return host.solflare?.isSolflare ? host.solflare : host.solana;
}

function u64Bytes(value: bigint): Uint8Array {
  const bytes = new Uint8Array(8); new DataView(bytes.buffer).setBigUint64(0, value, true); return bytes;
}

async function expectedDiscriminator(): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("global:record_sale"));
  return new Uint8Array(digest).slice(0, 8);
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

function verifyTransaction(transaction: Transaction, action: Offer, discriminator: Uint8Array): TransactionInstruction {
  if (transaction.instructions.length !== 1) throw new Error("The prepared transaction contains an unexpected number of instructions.");
  const instruction = transaction.instructions[0]!;
  if (!instruction.programId.equals(new PublicKey(action.programId))) throw new Error("The transaction targets an unexpected Solana program.");
  const expectedData = new Uint8Array([
    ...discriminator,
    ...u64Bytes(BigInt(action.saleId)),
    ...u64Bytes(BigInt(action.quantity)),
  ]);
  if (!equalBytes(instruction.data, expectedData)) throw new Error("The sale ID or quantity does not match the offer.");
  const expectedAccounts = [action.authority, action.store, action.product, action.customer, action.sale, "11111111111111111111111111111111"];
  if (instruction.keys.length !== expectedAccounts.length || instruction.keys.some((key, index) => !key.pubkey.equals(new PublicKey(expectedAccounts[index]!)))) {
    throw new Error("The transaction accounts do not match the displayed merchant, product, and customer.");
  }
  const expectedSigner = [true, false, false, false, false, false];
  const expectedWritable = [true, true, true, false, true, false];
  if (instruction.keys.some((key, index) => key.isSigner !== expectedSigner[index] || key.isWritable !== expectedWritable[index])) {
    throw new Error("The transaction account permissions do not match the expected POS instruction.");
  }
  if (!transaction.feePayer?.equals(new PublicKey(action.authority))) throw new Error("The merchant wallet is not set as transaction fee payer.");
  return instruction;
}

async function loadOffer(): Promise<void> {
  try {
    const response = await fetch(apiPath);
    const body = await response.json() as Offer & { message?: string };
    if (!response.ok) throw new Error(body.message ?? `Action API returned ${response.status}`);
    offer = body;
    byId("product").textContent = body.title;
    byId("description").textContent = body.description;
    const rows: [string, string][] = [
      ["Comercio", body.authority], ["Producto", body.productId], ["Cliente", body.customer],
      ["Cantidad", body.quantity], ["Precio unitario (minor units)", `${body.unitPriceMinor} ${body.currency}`],
      ["Total (minor units)", `${body.totalMinor} ${body.currency}`], ["Existencia antes", body.stock], ["Sale ID", body.saleId],
    ];
    const details = byId<HTMLDListElement>("details");
    details.replaceChildren(...rows.flatMap(([term, value]) => {
      const dt = document.createElement("dt"); dt.textContent = term;
      const dd = document.createElement("dd"); dd.textContent = value;
      return [dt, dd];
    }));
    details.hidden = false;
    connectButton.disabled = false;
    message("Oferta verificada en la red Devnet. Todavía no existe una venta.");
  } catch (error) {
    byId("product").textContent = "No se pudo cargar la oferta";
    message(error instanceof Error ? error.message : "Error al cargar la oferta", true);
  }
}

connectButton.addEventListener("click", async () => {
  try {
    wallet = getWallet();
    if (!wallet) throw new Error("Instala o activa Solflare y vuelve a cargar la página.");
    await wallet.connect();
    if (!wallet.publicKey) throw new Error("La wallet no devolvió una dirección pública.");
    byId("wallet").textContent = `Wallet conectada: ${wallet.publicKey.toBase58()}`;
    if (!offer || wallet.publicKey.toBase58() !== offer.authority) {
      submitButton.disabled = true;
      throw new Error("La wallet conectada no coincide con la autoridad configurada del comercio.");
    }
    submitButton.disabled = false;
    message("Wallet del comercio conectada. Revisa los datos antes de preparar la transacción.");
  } catch (error) { message(error instanceof Error ? error.message : "No se pudo conectar la wallet", true); }
});

submitButton.addEventListener("click", async () => {
  submitButton.disabled = true;
  let signatureSubmitted = false;
  try {
    if (!offer || !wallet?.publicKey) throw new Error("Conecta primero la wallet del comercio.");
    const response = await fetch(apiPath, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ account: wallet.publicKey.toBase58() }),
    });
    const action = await response.json() as ApiResponse;
    if (!response.ok) throw new Error(action.message ?? `Action API returned ${response.status}`);
    if (action.type !== "transaction" || !action.transaction) throw new Error("The Action did not return an unsigned transaction.");
    const transaction = Transaction.from(Uint8Array.from(atob(action.transaction), (character) => character.charCodeAt(0)));
    const expected = await expectedDiscriminator();
    const instruction = verifyTransaction(transaction, offer, expected);
    const review = `Approve this transaction in your wallet?\n\n${action.message ?? ""}\n\nProgram: ${instruction.programId.toBase58()}`;
    if (!window.confirm(review)) { message("Transacción cancelada. El registro no cambió."); submitButton.disabled = false; return; }
    const signed = await wallet.signTransaction(transaction);
    const signature = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, preflightCommitment: "confirmed" });
    signatureSubmitted = true;
    message("Transacción enviada. Esperando confirmación; no vuelvas a enviar mientras se resuelve…");
    const link = byId<HTMLAnchorElement>("explorer");
    link.href = `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
    link.hidden = false;
    const confirmation = await connection.confirmTransaction({ signature, blockhash: transaction.recentBlockhash!, lastValidBlockHeight: action.lastValidBlockHeight ?? await connection.getBlockHeight("confirmed") + 120 }, "confirmed").catch(() => null);
    if (!confirmation) {
      message("La firma fue enviada, pero la confirmación sigue pendiente. Revisa Explorer antes de intentar otra vez.", true);
      return;
    }
    if (confirmation.value.err) throw new Error(`La transacción se confirmó con error: ${JSON.stringify(confirmation.value.err)}`);
    let state: PosStatus | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const stateResponse = await fetch(`${apiPath}/status`);
      if (stateResponse.ok) state = await stateResponse.json() as PosStatus;
      if (state?.saleExists) break;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    if (!state?.saleExists || !state.sale || state.sale.saleId !== offer.saleId || state.sale.quantity !== offer.quantity || state.sale.totalMinor !== offer.totalMinor || BigInt(state.stock) !== BigInt(offer.stock) - BigInt(offer.quantity)) {
      message("La transacción se confirmó, pero el POS aún no refleja el recibo y el inventario esperados. Revisa Explorer y vuelve a consultar el estado antes de repetir.", true);
      return;
    }
    message(`Venta confirmada en Devnet. El recibo ${state.sale.saleId} registra ${state.sale.quantity} unidad(es); existencia actual: ${state.stock}. Revisa la firma en Explorer.`);
  } catch (error) {
    if (signatureSubmitted) {
      message(`La transacción fue enviada. Revisa Explorer antes de intentar otra vez. ${error instanceof Error ? error.message : ""}`, true);
      return;
    }
    message(error instanceof Error ? error.message : "No se pudo preparar o confirmar la venta", true);
    submitButton.disabled = false;
  }
});

void loadOffer();
