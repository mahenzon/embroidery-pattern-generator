"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import Image from "next/image";
import { designs, type Design } from "@/lib/landing-pattern";
import { cn } from "@/lib/utils";
import { useLanguage } from "../language";
import { buttonVariants } from "../ui/button-variants";

function Thumbnail({ design }: { design: Design }) {
  return (
    <Image
      alt=""
      src={design.url}
      width={52}
      height={39}
      unoptimized
      loading="eager"
      className="aspect-[4/3] w-13 shrink-0 rounded-md bg-muted object-contain"
    />
  );
}

interface Props {
  design: Design;
  photo?: Design;
  onChoose: (design: Design) => void;
}

export function DesignPicker({ design, photo, onChoose }: Props) {
  const { t } = useLanguage();
  const options = photo ? [photo, ...designs] : designs;

  return (
    <Select.Root
      value={design}
      itemToStringValue={(item) => item.id}
      itemToStringLabel={(item) => t.home.designs[item.id]}
      onValueChange={(item) => {
        if (item) onChoose(item);
      }}
    >
      <Select.Trigger
        aria-label={t.home.design}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "w-full justify-start gap-3 rounded-xl border-border py-2 pr-4 pl-2 font-semibold data-popup-open:border-primary sm:text-base"
        )}
      >
        <Thumbnail design={design} />
        <Select.Value className="truncate">
          {t.home.designs[design.id]}
        </Select.Value>
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 group-aria-expanded/button:rotate-180"
        />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          positionMethod="fixed"
          sideOffset={6}
          className="z-50"
        >
          <Select.Popup className="w-(--anchor-width) overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
            <Select.List className="max-h-(--available-height) overflow-y-auto overscroll-contain p-1">
              {options.map((item) => (
                <Select.Item
                  key={item.id}
                  value={item}
                  label={t.home.designs[item.id]}
                  className="flex cursor-pointer items-center gap-3 rounded-lg py-2 pr-3 pl-1.5 text-sm font-medium outline-none select-none data-highlighted:bg-muted data-selected:bg-secondary data-selected:text-primary sm:text-base"
                >
                  <Thumbnail design={item} />
                  <Select.ItemText>{t.home.designs[item.id]}</Select.ItemText>
                  <Select.ItemIndicator className="ml-auto">
                    <Check aria-hidden className="size-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
