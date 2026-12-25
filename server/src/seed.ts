import "dotenv/config";
import { connectDb, disconnectDb } from "./db.js";
import { Customer } from "./models/Customer.js";
import { Invoice } from "./models/Invoice.js";
import { Followup } from "./models/Followup.js";

const MONGODB_URI = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/collectdesk";

function daysAgo(n: number) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function daysFromNow(n: number) {
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000);
}

async function main() {
  await connectDb(MONGODB_URI);
  await Promise.all([Customer.deleteMany({}), Invoice.deleteMany({}), Followup.deleteMany({})]);

  const [ramesh, sita, vikram] = await Customer.create([
    { name: "Ramesh Traders", phone: "9876500001", area: "Market Road", creditLimit: 500000 },
    { name: "Sita General Store", phone: "9876500002", area: "Station Road", creditLimit: 200000 },
    { name: "Vikram Hardware", phone: "9876500003", area: "Old Town", creditLimit: 300000 },
  ]);

  await Invoice.create([
    {
      customerId: ramesh._id,
      number: "INV-1001",
      amount: 150000,
      balance: 150000,
      dueDate: daysAgo(75),
      payments: [],
    },
    {
      customerId: ramesh._id,
      number: "INV-1002",
      amount: 80000,
      balance: 30000,
      dueDate: daysAgo(10),
      payments: [{ amount: 50000, paidAt: daysAgo(3) }],
    },
    {
      customerId: sita._id,
      number: "INV-1003",
      amount: 60000,
      balance: 60000,
      dueDate: daysAgo(40),
      payments: [],
    },
    {
      customerId: vikram._id,
      number: "INV-1004",
      amount: 45000,
      balance: 0,
      dueDate: daysAgo(20),
      payments: [{ amount: 45000, paidAt: daysAgo(18) }],
    },
    {
      customerId: vikram._id,
      number: "INV-1005",
      amount: 25000,
      balance: 25000,
      dueDate: daysFromNow(5),
      payments: [],
    },
  ]);

  await Followup.create([
    { customerId: ramesh._id, note: "Promised to clear INV-1001 after Diwali stock sale", promisedDate: daysAgo(5) },
    { customerId: sita._id, note: "Will pay once her own customer settles", promisedDate: daysFromNow(3) },
  ]);

  console.log("Seeded 3 customers, 5 invoices, 2 follow-ups");
  await disconnectDb();
}

main().catch((err) => {
  console.error("Seed failed", err);
  process.exit(1);
});
