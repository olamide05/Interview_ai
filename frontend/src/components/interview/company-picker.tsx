"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import { cn } from "@/lib/utils";
import type { Company } from "@/lib/api";

interface CompanyPickerProps {
  companies: Company[];
  selectedId: string | null;
  onSelect: (company: Company) => void;
}

export function CompanyPicker({ companies, selectedId, onSelect }: CompanyPickerProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {companies.map((company, i) => {
        const selected = selectedId === company.id;
        return (
          <motion.button
            key={company.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => onSelect(company)}
            className={cn(
              "group flex flex-col items-center gap-2 rounded-xl border p-4 transition-all",
              selected
                ? "border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/10"
                : "border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10"
            )}
          >
            <div className="relative h-10 w-10 overflow-hidden rounded-lg bg-white p-1">
              {company.logo_url ? (
                <Image
                  src={company.logo_url}
                  alt={company.name}
                  fill
                  className="object-contain p-0.5"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-lg font-bold">
                  {company.name[0]}
                </span>
              )}
            </div>
            <span className="text-sm font-medium">{company.name}</span>
            <span className="text-xs text-muted-foreground capitalize">
              {company.interview_style?.replace(/_/g, " ")}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
