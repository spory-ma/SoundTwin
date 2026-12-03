"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

const COUNTRIES: Array<{ name: string; aliases?: string[] }> = [
  { name: "Afghanistan" },
  { name: "Albania" },
  { name: "Algeria" },
  { name: "Andorra" },
  { name: "Angola" },
  { name: "Argentina" },
  { name: "Armenia" },
  { name: "Australia", aliases: ["aus", "oz"] },
  { name: "Austria", aliases: ["osterreich"] },
  { name: "Azerbaijan" },
  { name: "Bahamas" },
  { name: "Bahrain" },
  { name: "Bangladesh" },
  { name: "Barbados" },
  { name: "Belarus" },
  { name: "Belgium" },
  { name: "Belize" },
  { name: "Benin" },
  { name: "Bhutan" },
  { name: "Bolivia" },
  { name: "Bosnia and Herzegovina" },
  { name: "Botswana" },
  { name: "Brazil", aliases: ["brasil"] },
  { name: "Brunei" },
  { name: "Bulgaria" },
  { name: "Burkina Faso" },
  { name: "Burundi" },
  { name: "Cambodia" },
  { name: "Cameroon" },
  { name: "Canada", aliases: ["can"] },
  { name: "Cape Verde" },
  { name: "Central African Republic" },
  { name: "Chad" },
  { name: "Chile" },
  { name: "China", aliases: ["prc"] },
  { name: "Colombia" },
  { name: "Comoros" },
  { name: "Congo" },
  { name: "Costa Rica" },
  { name: "Croatia", aliases: ["hrvatska"] },
  { name: "Cuba" },
  { name: "Cyprus" },
  { name: "Czech Republic", aliases: ["czechia"] },
  { name: "Denmark" },
  { name: "Djibouti" },
  { name: "Dominican Republic" },
  { name: "Ecuador" },
  { name: "Egypt" },
  { name: "El Salvador" },
  { name: "Estonia" },
  { name: "Eswatini" },
  { name: "Ethiopia" },
  { name: "Fiji" },
  { name: "Finland", aliases: ["suomi"] },
  { name: "France" },
  { name: "Gabon" },
  { name: "Gambia" },
  { name: "Georgia" },
  { name: "Germany", aliases: ["deutschland", "de"] },
  { name: "Ghana" },
  { name: "Greece" },
  { name: "Guatemala" },
  { name: "Guinea" },
  { name: "Guyana" },
  { name: "Haiti" },
  { name: "Honduras" },
  { name: "Hong Kong" },
  { name: "Hungary" },
  { name: "Iceland" },
  { name: "India" },
  { name: "Indonesia" },
  { name: "Iran" },
  { name: "Iraq" },
  { name: "Ireland" },
  { name: "Israel" },
  { name: "Italy", aliases: ["italia"] },
  { name: "Ivory Coast", aliases: ["cote d'ivoire"] },
  { name: "Jamaica" },
  { name: "Japan", aliases: ["nippon", "jp"] },
  { name: "Jordan" },
  { name: "Kazakhstan" },
  { name: "Kenya" },
  { name: "Kosovo" },
  { name: "Kuwait" },
  { name: "Kyrgyzstan" },
  { name: "Laos" },
  { name: "Latvia" },
  { name: "Lebanon" },
  { name: "Lesotho" },
  { name: "Liberia" },
  { name: "Libya" },
  { name: "Liechtenstein" },
  { name: "Lithuania" },
  { name: "Luxembourg" },
  { name: "Madagascar" },
  { name: "Malawi" },
  { name: "Malaysia" },
  { name: "Maldives" },
  { name: "Mali" },
  { name: "Malta" },
  { name: "Mauritania" },
  { name: "Mauritius" },
  { name: "Mexico", aliases: ["mex"] },
  { name: "Moldova" },
  { name: "Monaco" },
  { name: "Mongolia" },
  { name: "Montenegro" },
  { name: "Morocco" },
  { name: "Mozambique" },
  { name: "Myanmar" },
  { name: "Namibia" },
  { name: "Nepal" },
  { name: "Netherlands", aliases: ["holland", "nl"] },
  { name: "New Zealand", aliases: ["nz", "aotearoa"] },
  { name: "Nicaragua" },
  { name: "Niger" },
  { name: "Nigeria" },
  { name: "North Macedonia" },
  { name: "Norway" },
  { name: "Oman" },
  { name: "Pakistan" },
  { name: "Palestine" },
  { name: "Panama" },
  { name: "Papua New Guinea" },
  { name: "Paraguay" },
  { name: "Peru" },
  { name: "Philippines", aliases: ["ph"] },
  { name: "Poland", aliases: ["polska"] },
  { name: "Portugal" },
  { name: "Puerto Rico" },
  { name: "Qatar" },
  { name: "Romania" },
  { name: "Russia" },
  { name: "Rwanda" },
  { name: "Saudi Arabia", aliases: ["ksa"] },
  { name: "Senegal" },
  { name: "Serbia" },
  { name: "Sierra Leone" },
  { name: "Singapore", aliases: ["sg"] },
  { name: "Slovakia" },
  { name: "Slovenia" },
  { name: "Somalia" },
  { name: "South Africa", aliases: ["za"] },
  { name: "South Korea", aliases: ["korea", "rok", "kr"] },
  { name: "Spain", aliases: ["espana"] },
  { name: "Sri Lanka" },
  { name: "Sudan" },
  { name: "Suriname" },
  { name: "Sweden", aliases: ["sverige"] },
  { name: "Switzerland" },
  { name: "Syria" },
  { name: "Taiwan" },
  { name: "Tajikistan" },
  { name: "Tanzania" },
  { name: "Thailand" },
  { name: "Togo" },
  { name: "Trinidad and Tobago" },
  { name: "Tunisia" },
  { name: "Turkey", aliases: ["turkiye"] },
  { name: "Turkmenistan" },
  { name: "Uganda" },
  { name: "Ukraine" },
  { name: "United Arab Emirates", aliases: ["uae", "dubai"] },
  { name: "United Kingdom", aliases: ["uk", "england", "britain", "great britain", "scotland", "wales"] },
  { name: "United States", aliases: ["usa", "us", "america", "u.s.", "u.s.a."] },
  { name: "Uruguay" },
  { name: "Uzbekistan" },
  { name: "Venezuela" },
  { name: "Vietnam" },
  { name: "Yemen" },
  { name: "Zambia" },
  { name: "Zimbabwe" },
];

interface CountryComboboxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}

export function CountryCombobox({
  value,
  onChange,
  placeholder = "Start typing a country...",
  required = false,
}: CountryComboboxProps) {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return COUNTRIES;

    const startsWith: typeof COUNTRIES = [];
    const aliasOrContains: typeof COUNTRIES = [];

    for (const c of COUNTRIES) {
      const nameLower = c.name.toLowerCase();
      if (nameLower.startsWith(q)) {
        startsWith.push(c);
      } else if (
        nameLower.includes(q) ||
        c.aliases?.some((a) => a.startsWith(q) || a.includes(q))
      ) {
        aliasOrContains.push(c);
      }
    }
    return [...startsWith, ...aliasOrContains];
  }, [value]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [value]);

  useEffect(() => {
    const handleOutsideClick = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsideClick);
    return () => document.removeEventListener("pointerdown", handleOutsideClick);
  }, []);

  const selectCountry = (name: string) => {
    onChange(name);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[highlightIndex]) {
      e.preventDefault();
      selectCountry(filtered[highlightIndex].name);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" />
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-9 pr-9 text-base text-white placeholder-zinc-500 focus:border-lime-400 focus:outline-none sm:text-sm"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-zinc-500 hover:text-zinc-300"
          aria-label="Toggle country list"
        >
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <ul
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-1 shadow-2xl"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-zinc-500">
              No matching country — you can still keep &ldquo;{value}&rdquo;
            </li>
          ) : (
            filtered.map((country, idx) => {
              const isSelected = country.name.toLowerCase() === value.trim().toLowerCase();
              const isHighlighted = idx === highlightIndex;
              return (
                <li
                  key={country.name}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectCountry(country.name);
                  }}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                    isHighlighted
                      ? "bg-lime-400/15 text-lime-300"
                      : "text-zinc-200 hover:bg-zinc-900"
                  }`}
                >
                  <span>{country.name}</span>
                  {isSelected && <Check className="h-4 w-4 text-lime-400" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
