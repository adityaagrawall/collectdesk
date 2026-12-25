import "dotenv/config";
import { connectDb, disconnectDb } from "./db.js";
import { Customer } from "./models/Customer.js";
import { Invoice, type PaymentMode } from "./models/Invoice.js";
import { Followup } from "./models/Followup.js";

const MONGODB_URI = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/collectdesk";
const DAY = 24 * 60 * 60 * 1000;
const ago = (n: number) => new Date(Date.now() - n * DAY);
const rs = (rupees: number) => rupees * 100;

/** [amount, days since due (negative = not yet due), payments as [amount, days ago]] */
type SeedInvoice = [number, number, [number, number][]?];
/** [note, logged days ago, promised days ago (negative = future), promised amount] */
type SeedPromise = [string, number, number, number?];

const SHOPS: [string, string, string, number, SeedInvoice[], SeedPromise?][] = [
  ["Ramesh Traders", "9876500001", "Market Road", 300000, [[84000, 75], [52000, 10, [[20000, 3]]], [31000, -12]], ["Will clear the old bill after stock sale", 14, 5, 50000]],
  ["Sita General Store", "9876500002", "Station Road", 100000, [[36000, 40], [18500, -4]], ["Waiting for her own customer to settle", 2, -3, 20000]],
  ["Vikram Hardware", "9876500003", "Old Town", 150000, [[45000, 120, [[45000, 110]]], [28000, -5]]],
  ["Gupta Provision", "9876500004", "Civil Lines", 120000, [[64000, 95, [[20000, 60]]], [22000, 35]]],
  ["Maa Durga Kirana", "9876500005", "Bypass Chowk", 80000, [[24000, 18], [15000, -6]]],
  ["New Bharat Stores", "9876500006", "Market Road", 200000, [[91000, 52, [[40000, 30]]], [38000, 8]], ["Cheque promised", 9, 2, 50000]],
  ["Agrawal Brothers", "9876500007", "Mandi Gate", 400000, [[132000, 150, [[132000, 130]]], [76000, 65, [[76000, 20]]], [58000, -9]]],
  ["City Mart", "9876500008", "Station Road", 250000, [[47000, 27], [52000, -15]], ["Will pay on Monday", 1, -2]],
  ["Laxmi Enterprises", "9876500009", "Industrial Area", 100000, [[72000, 68]], ["Asked for two weeks", 20, 6, 72000]],
  ["Shyam Sweets", "9876500010", "Temple Road", 60000, [[12500, 6], [19000, -2]]],
  ["Hari Om Agency", "9876500011", "Old Town", 180000, [[55000, 100, [[55000, 85]]], [43000, 45, [[43000, 12]]]]],
  ["Janta Store", "9876500012", "Civil Lines", 90000, [[33000, 33]]],
];

const MODES: PaymentMode[] = ["upi", "cash", "bank", "cheque"];

async function main() {
  await connectDb(MONGODB_URI);
  await Promise.all([Customer.deleteMany({}), Invoice.deleteMany({}), Followup.deleteMany({})]);

  let number = 1001;
  let mode = 0;
  for (const [name, phone, area, limit, invoices, promise] of SHOPS) {
    const customer = await Customer.create({ name, phone, area, creditLimit: rs(limit) });
    for (const [amount, daysOverdue, payments = []] of invoices) {
      await Invoice.create({
        customerId: customer._id,
        number: `INV-${number++}`,
        amount: rs(amount),
        balance: rs(amount - payments.reduce((sum, [paid]) => sum + paid, 0)),
        dueDate: ago(daysOverdue),
        payments: payments.map(([paid, when]) => ({ amount: rs(paid), paidAt: ago(when), mode: MODES[mode++ % 4] })),
      });
    }
    if (promise) {
      const [note, logged, due, amount] = promise;
      // keep the back-dated createdAt so promises look realistic
      await new Followup({
        customerId: customer._id,
        note,
        createdAt: ago(logged),
        promisedDate: ago(due),
        promisedAmount: amount ? rs(amount) : undefined,
      }).save({ timestamps: false });
    }
  }

  console.log(`Seeded ${SHOPS.length} customers with invoices, payments and promises`);
  await disconnectDb();
}

main().catch((err) => {
  console.error("Seed failed", err);
  process.exit(1);
});
