import { Activity, BarChart3, Database, LayoutDashboard } from "lucide-react";

export const sections = {
  overview: { name: "Overview", title: "Sales Dashboard", description: "See revenue, profit and orders for the sample shop.", icon: LayoutDashboard },
  data: { name: "Data", title: "Sales Data", description: "Download the sample or check and clean your own file.", icon: Database },
  analytics: { name: "Charts", title: "Sales Charts", description: "Compare products, categories and monthly results.", icon: BarChart3 },
  predictions: { name: "Forecast", title: "Sales Forecast", description: "See estimated weekly sales and compare them with past results.", icon: Activity },
};

export type Section = keyof typeof sections;
