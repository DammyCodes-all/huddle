import { notFound } from "next/navigation";
import { isShareKind } from "../../../social";
import { socialMetadata } from "../../social-metadata";
import Home from "../../page";

type Props = PageProps<"/share/[kind]">;
async function kindFor({ params }: Props) {
  const { kind } = await params;
  if (!isShareKind(kind)) notFound();
  return kind;
}
export async function generateMetadata(props: Props) {
  return socialMetadata(await kindFor(props));
}
export default async function Shared(props: Props) {
  await kindFor(props);
  return <Home />;
}
