import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { sections, type Section } from "@/lib/sections";
export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params;
  const current = (section[0] ?? "overview") as Section;
  if (section.length > 1 || !Object.hasOwn(sections, current)) notFound();
  return <Workspace section={current} demo={false} />;
}
