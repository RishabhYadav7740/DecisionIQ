import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "DecisionIQ — Sales Dashboard",
  description: "Explore sample sales, compare products and view a weekly forecast.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('diq-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}" }} /></head><body>{children}</body></html>;
}
