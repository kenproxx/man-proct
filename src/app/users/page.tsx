import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireSession, ROLE_LABEL } from "@/lib/auth";
import { changePasswordAction, createUserAction, toggleUserAction } from "../actions";
import { Flash } from "../ui";
export const dynamic = "force-dynamic";
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const rows = session.role === "owner" ? await getDb().select().from(users).orderBy(asc(users.id)) : [];
  return (
    <>
      <h1>Tài khoản &amp; phân quyền</h1><Flash searchParams={sp} />
      <p className="muted">Hiện tại dùng một mình thì chỉ cần tài khoản chủ shop. Khi có nhân viên, tạo thêm tài khoản bán hàng/kỹ thuật ở đây — phân quyền đã xây sẵn.</p>
      <div className="card"><h2>Đổi mật khẩu của tôi</h2>
        <form action={changePasswordAction}><div className="formgrid">
          <div><label>Mật khẩu hiện tại</label><input name="current" type="password" required /></div>
          <div><label>Mật khẩu mới</label><input name="next" type="password" required minLength={6} /></div>
        </div><button>Đổi mật khẩu</button></form>
      </div>
      {session.role === "owner" && <>
        <div className="card"><h2>Tạo tài khoản nhân viên</h2>
          <form action={createUserAction}><div className="formgrid">
            <div><label>Tên</label><input name="name" required /></div>
            <div><label>Email đăng nhập</label><input name="email" type="email" required /></div>
            <div><label>Mật khẩu</label><input name="password" type="password" required minLength={6} /></div>
            <div><label>Vai</label><select name="role"><option value="sales">Bán hàng</option><option value="technician">Kỹ thuật</option><option value="owner">Chủ shop</option></select></div>
          </div><button>Tạo tài khoản</button></form>
        </div>
        <div className="tablewrap"><table><thead><tr><th>Tên</th><th>Email</th><th>Vai</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>{rows.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{ROLE_LABEL[u.role]}</td>
            <td>{u.active ? <span className="badge ok">Đang dùng</span> : <span className="badge bad">Đã khóa</span>}</td>
            <td>{u.id !== session.uid && <form action={toggleUserAction} className="inline"><input type="hidden" name="id" value={u.id} />
              <button className="secondary" style={{ margin: 0 }}>{u.active ? "Khóa" : "Mở khóa"}</button></form>}</td></tr>)}</tbody></table></div>
      </>}
    </>
  );
}
