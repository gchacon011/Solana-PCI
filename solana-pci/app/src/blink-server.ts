import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";

const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID ?? "GRT9XiR764J2b6HygvgrmjEN7cJH9d8RRFKr1uJG4cLX");
const STORE_SEED = Buffer.from("store");
const PRODUCT_SEED = Buffer.from("product");
const CUSTOMER_SEED = Buffer.from("customer");
const SALE_SEED = Buffer.from("sale");
const ACTION_PATH = "/api/actions/venta-rapida";
const STATUS_PATH = "/api/actions/venta-rapida/status";
const ACTION_URL = "/venta-rapida";

function loadLocalEnv(): void {
  // The local file is optional; process environment values always take precedence.
  try {
    const text = readFileSync(".env.blink.local", "utf8");
    for (const line of text.split(/\r?\n/u)) {
      const match = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/u.exec(line);
      if (match?.[1] && process.env[match[1]] === undefined) {
        process.env[match[1]] = (match[2] ?? "").replace(/^(["'])(.*)\1$/u, "$2");
      }
    }
  } catch {
    // A missing example-local configuration is reported by readConfig below.
  }
}

loadLocalEnv();

type Config = {
  rpcUrl: string;
  origin: string;
  authority: PublicKey;
  customerWallet: PublicKey;
  productId: bigint;
  saleId: bigint;
  quantity: bigint;
};

type StoreData = { authority: PublicKey; name: string; currency: string };
type ProductData = { store: PublicKey; productId: bigint; name: string; priceMinor: bigint; stock: bigint; active: boolean };
type CustomerData = { store: PublicKey; wallet: PublicKey; displayName: string };
type SaleData = { store: PublicKey; product: PublicKey; customer: PublicKey; saleId: bigint; quantity: bigint; unitPriceMinor: bigint; totalMinor: bigint; soldAt: bigint };

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function readConfig(): Config {
  const required = ["BLINK_AUTHORITY", "BLINK_CUSTOMER_WALLET", "BLINK_PRODUCT_ID", "BLINK_SALE_ID", "BLINK_QUANTITY"] as const;
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new HttpError(503, `Action configuration missing: ${missing.join(", ")}`);
  const integer = (name: string): bigint => {
    const value = process.env[name] ?? "";
    if (!/^\d+$/u.test(value)) throw new HttpError(503, `${name} must be an unsigned integer`);
    return BigInt(value);
  };
  const productId = integer("BLINK_PRODUCT_ID");
  const saleId = integer("BLINK_SALE_ID");
  const quantity = integer("BLINK_QUANTITY");
  if (quantity < 1n) throw new HttpError(503, "BLINK_QUANTITY must be greater than zero");
  if (productId > 0xffff_ffff_ffff_ffffn || saleId > 0xffff_ffff_ffff_ffffn || quantity > 0xffff_ffff_ffff_ffffn) {
    throw new HttpError(503, "Configured identifiers and quantity must fit in u64");
  }
  let authority: PublicKey; let customerWallet: PublicKey;
  try {
    authority = new PublicKey(process.env.BLINK_AUTHORITY!);
    customerWallet = new PublicKey(process.env.BLINK_CUSTOMER_WALLET!);
  } catch { throw new HttpError(503, "BLINK_AUTHORITY or BLINK_CUSTOMER_WALLET is not a valid public key"); }
  return {
    rpcUrl: process.env.RPC_URL ?? "https://api.devnet.solana.com",
    origin: process.env.BLINK_ORIGIN ?? "http://localhost:5173",
    authority,
    customerWallet,
    productId,
    saleId,
    quantity,
  };
}

function u64(value: bigint): Buffer {
  const bytes = Buffer.alloc(8); bytes.writeBigUInt64LE(value); return bytes;
}

export function recordSaleData(saleId: bigint, quantity: bigint): Buffer {
  return Buffer.concat([
    createHash("sha256").update("global:record_sale").digest().subarray(0, 8),
    u64(saleId),
    u64(quantity),
  ]);
}

class Reader {
  private offset = 8; // Anchor account discriminator
  constructor(private readonly data: Buffer, accountName: string) {
    const expected = createHash("sha256").update(`account:${accountName}`).digest().subarray(0, 8);
    if (!data.subarray(0, 8).equals(expected)) throw new HttpError(503, `The configured account is not an Anchor ${accountName} account`);
  }
  pubkey(): PublicKey { const value = new PublicKey(this.take(32)); return value; }
  u64(): bigint { const value = this.take(8).readBigUInt64LE(); return value; }
  i64(): bigint { const value = this.take(8).readBigInt64LE(); return value; }
  u8(): number { return this.take(1)[0] ?? 0; }
  bool(): boolean { return this.u8() === 1; }
  string(): string { const length = this.take(4).readUInt32LE(); return this.take(length).toString("utf8"); }
  private take(size: number): Buffer {
    if (this.offset + size > this.data.length) throw new HttpError(503, "An on-chain POS account is truncated or has an incompatible layout");
    const value = this.data.subarray(this.offset, this.offset + size); this.offset += size; return value;
  }
}

function readStore(data: Buffer): StoreData {
  const r = new Reader(data, "Store"); const authority = r.pubkey(); const name = r.string(); const currency = r.string();
  return { authority, name, currency };
}
function readProduct(data: Buffer): ProductData {
  const r = new Reader(data, "Product"); const store = r.pubkey(); const productId = r.u64(); const name = r.string();
  const priceMinor = r.u64(); const stock = r.u64(); const active = r.bool();
  return { store, productId, name, priceMinor, stock, active };
}
function readCustomer(data: Buffer): CustomerData {
  const r = new Reader(data, "Customer"); const store = r.pubkey(); const wallet = r.pubkey(); const displayName = r.string();
  return { store, wallet, displayName };
}
function readSale(data: Buffer): SaleData {
  const r = new Reader(data, "Sale"); const store = r.pubkey(); const product = r.pubkey(); const customer = r.pubkey();
  const saleId = r.u64(); const quantity = r.u64(); const unitPriceMinor = r.u64(); const totalMinor = r.u64(); const soldAt = r.i64();
  return { store, product, customer, saleId, quantity, unitPriceMinor, totalMinor, soldAt };
}

function derive(seeds: Buffer[], programId = PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

async function loadOffer(connection: Connection, config: Config, allowRecorded = false) {
  const storeAddress = derive([STORE_SEED, config.authority.toBuffer()]);
  const productAddress = derive([PRODUCT_SEED, storeAddress.toBuffer(), u64(config.productId)]);
  const customerAddress = derive([CUSTOMER_SEED, storeAddress.toBuffer(), config.customerWallet.toBuffer()]);
  const saleAddress = derive([SALE_SEED, storeAddress.toBuffer(), u64(config.saleId)]);
  const [storeInfo, productInfo, customerInfo, saleInfo] = await connection.getMultipleAccountsInfo(
    [storeAddress, productAddress, customerAddress, saleAddress], "confirmed",
  );
  if (!storeInfo || !productInfo || !customerInfo) throw new HttpError(404, "Configured store, product, or customer does not exist on this cluster");
  if (![storeInfo, productInfo, customerInfo].every((account) => account.owner.equals(PROGRAM_ID))) {
    throw new HttpError(404, "A configured POS account is not owned by the configured program");
  }
  let store: StoreData; let product: ProductData; let customer: CustomerData;
  try { store = readStore(storeInfo.data); product = readProduct(productInfo.data); customer = readCustomer(customerInfo.data); }
  catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(503, "Could not decode configured POS accounts"); }
  if (!store.authority.equals(config.authority) || !product.store.equals(storeAddress) || product.productId !== config.productId || !customer.store.equals(storeAddress) || !customer.wallet.equals(config.customerWallet)) {
    throw new HttpError(404, "Configured POS accounts do not match their expected addresses");
  }
  if (saleInfo && !allowRecorded) throw new HttpError(409, "This sale ID has already been recorded; configure a fresh sale ID before retrying");
  let sale: SaleData | undefined;
  if (saleInfo) {
    if (!saleInfo.owner.equals(PROGRAM_ID)) throw new HttpError(409, "The configured sale address is occupied by an unexpected account");
    try { sale = readSale(saleInfo.data); } catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(503, "Could not decode the sale receipt"); }
    if (!sale.store.equals(storeAddress) || !sale.product.equals(productAddress) || !sale.customer.equals(config.customerWallet) || sale.saleId !== config.saleId) {
      throw new HttpError(409, "The configured sale address contains an unexpected receipt");
    }
  }
  if (!allowRecorded && !product.active) throw new HttpError(409, "This product is inactive");
  if (!allowRecorded && product.stock < config.quantity) throw new HttpError(409, "There is not enough stock for this fixed offer");
  const totalMinor = product.priceMinor * config.quantity;
  if (totalMinor > 0xffff_ffff_ffff_ffffn) throw new HttpError(409, "The configured sale total exceeds the POS u64 limit");
  return { storeAddress, productAddress, customerAddress, saleAddress, store, product, customer, totalMinor, sale };
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => { body += chunk.toString("utf8"); if (body.length > 4_096) reject(new HttpError(400, "Request body is too large")); });
    req.on("end", () => { try { resolve(JSON.parse(body || "{}") as unknown); } catch { reject(new HttpError(400, "Request body must be valid JSON")); } });
    req.on("error", reject);
  });
}

export function createBlinkServer(): ReturnType<typeof createServer> {
  return createServer(async (req, res) => {
    let config: Config;
    try { config = readConfig(); } catch (error) { const e = error instanceof HttpError ? error : new HttpError(503, "Action configuration is unavailable"); json(res, e.status, { message: e.message }); return; }
    const origin = req.headers.origin;
    const allowedOrigins = (process.env.BLINK_ALLOWED_ORIGINS ?? config.origin).split(",").map((item) => item.trim()).filter(Boolean);
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS" && (req.url === ACTION_PATH || req.url === STATUS_PATH)) { res.writeHead(204); res.end(); return; }
    if (req.url !== ACTION_PATH && req.url !== STATUS_PATH) { json(res, 404, { message: "Not found" }); return; }
    if (req.url === STATUS_PATH && req.method !== "GET") { res.setHeader("Allow", "GET, OPTIONS"); json(res, 405, { message: "Method not allowed" }); return; }
    if (req.url === ACTION_PATH && req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST, OPTIONS"); json(res, 405, { message: "Method not allowed" }); return; }
    try {
      const connection = new Connection(config.rpcUrl, "confirmed");
      const offer = await loadOffer(connection, config, req.url === STATUS_PATH);
      if (req.url === STATUS_PATH) {
        json(res, 200, {
          saleExists: Boolean(offer.sale), stock: offer.product.stock.toString(),
          sale: offer.sale ? {
            saleId: offer.sale.saleId.toString(), quantity: offer.sale.quantity.toString(),
            unitPriceMinor: offer.sale.unitPriceMinor.toString(), totalMinor: offer.sale.totalMinor.toString(), soldAt: offer.sale.soldAt.toString(),
          } : null,
        });
        return;
      }
      if (req.method === "GET") {
        json(res, 200, {
          type: "action", icon: `${config.origin}/pos-icon.svg`, title: `${offer.product.name} · ${offer.store.name}`,
          description: `Registrar ${config.quantity} unidad(es) para ${offer.customer.displayName}. Total: ${offer.totalMinor} ${offer.store.currency} minor unit(s). Esta operación registra la venta y descuenta inventario; no cobra al cliente.`,
          label: "Registrar venta",
          programId: PROGRAM_ID.toBase58(), authority: config.authority.toBase58(), store: offer.storeAddress.toBase58(),
          product: offer.productAddress.toBase58(), customer: offer.customerAddress.toBase58(), sale: offer.saleAddress.toBase58(),
          saleId: config.saleId.toString(), productId: config.productId.toString(), quantity: config.quantity.toString(), stock: offer.product.stock.toString(),
          unitPriceMinor: offer.product.priceMinor.toString(), totalMinor: offer.totalMinor.toString(), currency: offer.store.currency,
        });
        return;
      }
      const body = await readBody(req);
      const account = typeof body === "object" && body !== null && "account" in body ? (body as {account?: unknown}).account : undefined;
      if (typeof account !== "string") throw new HttpError(400, "POST body must include the connected wallet's account address");
      let connected: PublicKey;
      try { connected = new PublicKey(account); } catch { throw new HttpError(400, "Connected wallet address is invalid"); }
      if (!connected.equals(config.authority)) throw new HttpError(403, "Connect the configured merchant authority wallet to prepare this sale");

      const latest = await connection.getLatestBlockhash("confirmed");
      const data = recordSaleData(config.saleId, config.quantity);
      const instruction = new TransactionInstruction({
        programId: PROGRAM_ID,
        keys: [
          { pubkey: config.authority, isSigner: true, isWritable: true },
          { pubkey: offer.storeAddress, isSigner: false, isWritable: true },
          { pubkey: offer.productAddress, isSigner: false, isWritable: true },
          { pubkey: offer.customerAddress, isSigner: false, isWritable: false },
          { pubkey: offer.saleAddress, isSigner: false, isWritable: true },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ], data,
      });
      const transaction = new Transaction({ feePayer: config.authority }).add(instruction);
      transaction.recentBlockhash = latest.blockhash;
      json(res, 200, {
        type: "transaction", transaction: transaction.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
        lastValidBlockHeight: latest.lastValidBlockHeight,
        message: `Review: ${offer.customer.displayName}, ${offer.product.name}, ${config.quantity} unit(s), ${offer.totalMinor} ${offer.store.currency} minor unit(s). Merchant authority pays the network fee. No customer payment is collected.`,
      });
    } catch (error) {
      const e = error instanceof HttpError ? error : new HttpError(503, "The POS Action could not prepare this offer from the configured RPC");
      json(res, e.status, { message: e.message });
    }
  });
}

const port = Number(process.env.BLINK_API_PORT ?? 8787);
if (process.env.NODE_ENV !== "test") {
  createBlinkServer().listen(port, "0.0.0.0", () => console.log(`POS Action API listening on http://localhost:${port}${ACTION_PATH}`));
}
