import { notFound } from "next/navigation";
import Gallery from "./gallery";
export default function Playground() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Gallery />;
}
