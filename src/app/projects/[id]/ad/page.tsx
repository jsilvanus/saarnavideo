"use client";

import { use } from "react";
import AdEditor from "@/components/AdEditor";

export default function ProjectAdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <AdEditor projectId={id} />;
}
