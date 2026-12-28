import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { customers } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { createCustomerAction } from "../actions";
import { Flash } from "../ui";
export const dynamic = "force-dynamic";
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  await requireSession(["owner", "sales"]);
  const sp = await searchParams;
  const rows = await getDb().select().from(customers).orderBy(asc(customers.name));
  return (
    <>
      <h1>Khách hàng</h1><Flash searchParams={sp} />
      <div className="card"><h2>Thêm khách</h2>
        <form action={createCustomerAction}><div className="formgrid">
          <div><label>Tên khách *</label><input name="name" required /></div>
          <div><label>Số điện thoại *</label><input name="phone" required inputMode="tel" /></div>
          <div><label>Địa chỉ</label><input name="address" /></div>
          <div><label>Zalo</label><input name="zalo" /></div>
        </div><button>Thêm khách</button></form>
      </div>
      <div className="tablewrap"><table><thead><tr><th>Tên</th><th>SĐT</th><th>Địa chỉ</th><th>Zalo</th></tr></thead>
        <tbody>{rows.map((c) => <tr key={c.id}><td><Link href={`/customers/${c.id}`}>{c.name}</Link></td><td>{c.phone}</td><td>{c.address ?? "—"}</td><td>{c.zalo ?? "—"}</td></tr>)}</tbody></table></div>
    </>
  );
}
