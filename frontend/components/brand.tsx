import Link from "next/link";
import { Activity } from "lucide-react";
export function Brand({ dark = false }: { dark?: boolean }) {
  return <Link className={dark ? "brand brand-dark" : "brand"} href="/" aria-label="DecisionIQ home">
    <span className="brand-icon"><Activity size={21} strokeWidth={2.8} /></span>
    <span>Decision<span className="brand-iq">IQ</span></span>
  </Link>;
}
