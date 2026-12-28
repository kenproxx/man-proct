import { loginAction } from "../actions";
import { Flash } from "../ui";
export const dynamic = "force-dynamic";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="card" style={{ maxWidth: 420, margin: "40px auto" }}>
      <h1>Đăng nhập</h1>
      <Flash searchParams={sp} />
      <form action={loginAction}>
        <label>Email</label>
        <input name="email" type="email" required autoComplete="username" />
        <label>Mật khẩu</label>
        <input name="password" type="password" required autoComplete="current-password" />
        <button type="submit" style={{ width: "100%" }}>Đăng nhập</button>
      </form>
      <p className="muted">Tài khoản chủ shop đầu tiên được tạo bằng lệnh seed (xem README).</p>
    </div>
  );
}
