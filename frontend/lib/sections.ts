import { Activity, BarChart3, BookOpen, Database, FileText, LayoutDashboard, Settings, Sparkles } from 'lucide-react';
export const sections = {
  overview: { name: "Overview", title: "Business Overview", description: "Monitor performance and spot changes across your business.", icon: LayoutDashboard },
  data: { name: "Data Management", title: "Data Management", description: "Upload, validate and prepare datasets for analysis.", icon: Database },
  analytics: { name: "Business Analytics", title: "Business Analytics", description: "Explore revenue, profitability and the performance of your products.", icon: BarChart3 },
  predictions: { name: "Predictive Analytics", title: "Predictive Analytics", description: "Evaluate sales estimates and investigate unusual observations.", icon: Activity },
  assistant: { name: "AI Assistant", title: "AI Business Assistant", description: "Ask questions about your selected dataset and business knowledge.", icon: Sparkles },
  knowledge: { name: "Knowledge Base", title: "Knowledge Base", description: "Manage business documents and find relevant guidance.", icon: BookOpen },
  decisions: { name: "Decision Center", title: "Decision Center", description: "Generate a prioritized business decision report with supporting evidence.", icon: FileText },
  settings: { name: "Settings", title: "Settings", description: "Manage your profile, theme and workspace resources.", icon: Settings },
};
export type Section = keyof typeof sections;
