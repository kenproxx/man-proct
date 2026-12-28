import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { getSession, ROLE_LABEL } from "@/lib/auth";
import { logoutAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quản lý kho máy 2 thì", description: "Bán máy, sửa chữa, bảo hành và tồn kho cho shop máy 2 thì" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getSession().catch(() => null);
  return (
    <html lang="vi">
      <body>
        <header className="top">
          <Link className="brand" href="/">Kho máy 2 thì</Link>
          {session && (
            <>
              <nav>
                <Link href="/">Tổng quan</Link>
                <Link href="/sales">Bán hàng</Link>
                <Link href="/repairs">Sửa chữa</Link>
                <Link href="/stock">Kho</Link>
                <Link href="/catalog">Danh mục</Link>
                <Link href="/customers">Khách hàng</Link>
                <Link href="/warranty">Tra bảo hành</Link>
                <Link href="/reports">Báo cáo</Link>
                <Link href="/search">Tìm kiếm</Link>
                <Link href="/data">Dữ liệu</Link>
                <Link href="/users">Tài khoản</Link>
              </nav>
              <span style={{ marginLeft: "auto" }} className="muted">
                <span style={{ color: "#d7f0e6" }}>{session.name} · {ROLE_LABEL[session.role]}</span>{" "}
                <form action={logoutAction} className="inline"><button className="secondary" style={{ marginTop: 0, padding: "5px 10px" }}>Đăng xuất</button></form>
              </span>
            </>
          )}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
