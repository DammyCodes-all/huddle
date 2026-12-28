import { notFound } from "next/navigation";
import MapSample from "./sample";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  return <MapSample view={(await searchParams).view} />;
}
