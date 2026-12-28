"use client";
export function PrintButton({ label = "In phiếu" }: { label?: string }) {
  return <button type="button" className="noprint" onClick={() => window.print()}>{label}</button>;
}
export function Flash({ searchParams }: { searchParams: { msg?: string; error?: string } }) {
  return (
    <>
      {searchParams.msg && <div className="msg">{searchParams.msg}</div>}
      {searchParams.error && <div className="error">{searchParams.error}</div>}
    </>
  );
}
