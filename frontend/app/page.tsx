import Link from "next/link";
import { ArrowRight, BarChart3, Database, LayoutDashboard, LineChart } from "lucide-react";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";

const features = [
  { icon: BarChart3, title: "Business analytics", body: "Track revenue, profitability and product performance in a single workspace." },
  { icon: LineChart, title: "Forecasts and alerts", body: "Compare sales estimates against historical performance and review unusual transactions." },
  { icon: Database, title: "Clean a sales file", body: "Preview a CSV or Excel file, map columns, and download cleaned data." },
];

export default function Home() {
  return <div className="landing">
    <header className="landing-header"><Brand /></header>
    <main className="landing-main">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span /> Business intelligence</div>
          <h1>Explore retail sales in one dashboard.</h1>
          <p>See what sold, compare revenue and profit, and explore a weekly forecast using sample data.</p>
          <div className="hero-actions">
            <Link href="/demo" className={buttonVariants()}>Open dashboard <ArrowRight size={17} /></Link>
          </div>
        </div>
        <div className="product-preview" aria-label="Preview of the DecisionIQ overview">
          <div className="preview-header"><span className="preview-lights"><i /><i /><i /></span><span>DecisionIQ workspace</span><span /></div>
          <div className="preview-window">
            <div className="preview-nav">
              <div className="preview-logo"><LayoutDashboard size={17} /></div>
              {[LayoutDashboard, Database, BarChart3, LineChart].map((Icon, index) => <span key={index} className={index === 0 ? "preview-active" : ""}><Icon size={15} /></span>)}
            </div>
            <div className="preview-content">
              <div className="preview-title">Business Overview <span>Retail demo</span></div>
              <div className="preview-kpis">{["Revenue", "Net profit", "Sales forecast"].map(label => <div key={label}><span>{label}</span><i /><b /></div>)}</div>
              <div className="preview-graph">
                <strong>Revenue and profit</strong>
                <div className="preview-bars">{[44, 51, 47, 59, 69, 64, 74, 69, 86, 92, 81, 97].map((height, index) => <span key={index}><i style={{ height: height + "%" }} /><b style={{ height: (height * .55) + "%" }} /></span>)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="features" aria-label="Main features">{features.map(({ icon: Icon, title, body }) =>
        <article className="feature" key={title}><div className="feature-icon"><Icon size={21} /></div><h2>{title}</h2><p>{body}</p></article>)}</section>
    </main>
    <footer className="landing-footer"><Brand /><span>Retail sales analytics</span><Link href="/demo">Open dashboard <ArrowRight size={14} /></Link></footer>
  </div>;
}
