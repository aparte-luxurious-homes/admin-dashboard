"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { FaPlus, FaMinus } from "react-icons/fa6";
import { IoBedOutline } from "react-icons/io5";
import { TbCurrencyNaira, TbToolsKitchen } from "react-icons/tb";
import { PiBathtub } from "react-icons/pi";
import { LuSofa, LuUsers } from "react-icons/lu";
import AmenityPicker from "../AmenityPicker";
import { AmenityPickerScope, amenityPickerOptions } from "../amenitySelection";
import { DiscountType, IAmenity, IDiscountPolicy, PropertyType } from "../types";
import DiscountPolicyEditor from "../DiscountPolicyEditor";
import HallFields from "../HallFields";
import { headlineRate, validateHall } from "../venue";
import NumberField, {
  cleanNumberText,
  editableMoney,
  moneyOrZero,
  selectOnFocus,
} from "../numberInput";
import { UnitFormValues, createEmptyUnit } from "./types";

/** The unit the drawer edits: a zero caution fee shows as an empty field. */
const toDrawerUnit = (unit: UnitFormValues | null, venue: boolean): UnitFormValues => {
  const base = unit ?? createEmptyUnit(venue);
  return { ...base, caution_fee: editableMoney(base.caution_fee) };
};
import { formatMoney } from "@/src/lib/utils";
import { UserRole } from "@/src/lib/enums";

type ConfigField = {
  id: keyof Pick<
    UnitFormValues,
    | "bedroom_count"
    | "kitchen_count"
    | "bathroom_count"
    | "living_room_count"
    | "max_guests"
  >;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
};

const CONFIG_FIELDS: ConfigField[] = [
  { id: "bedroom_count", label: "Bedrooms", icon: IoBedOutline },
  { id: "kitchen_count", label: "Kitchens", icon: TbToolsKitchen },
  { id: "bathroom_count", label: "Bathrooms", icon: PiBathtub },
  { id: "living_room_count", label: "Living Rooms", icon: LuSofa },
  { id: "max_guests", label: "Max Guests", icon: LuUsers },
];

const MAX_VALUES: Record<string, number> = {
  bedroom_count: 20,
  kitchen_count: 5,
  bathroom_count: 15,
  living_room_count: 10,
  max_guests: 50,
  count: 100,
};

function NumberInput({
  field,
  value,
  onChange,
  min = 0,
  max = 100,
}: {
  field: ConfigField;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const [dv, setDv] = useState(value.toString());
  useEffect(() => {
    setDv(value.toString());
  }, [value]);

  const clamp = (n: number) => Math.min(Math.max(n, min), max);
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const r = e.target.value;
    if (r === "") {
      setDv("");
      return;
    }
    const c = r.replace(/^0+/, "").replace(/[^\d]/g, "") || "0";
    const n = parseInt(c, 10);
    if (!isNaN(n)) {
      const v = clamp(n);
      setDv(v.toString());
      onChange(v);
    }
  };
  const handleBlur = () => {
    setIsFocused(false);
    const v = clamp(parseInt(dv, 10) || 0);
    setDv(v.toString());
    onChange(v);
  };

  return (
    <div className="relative">
      <div
        className={`absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none transition-colors ${isFocused ? "text-primary" : "text-zinc-400"}`}
      >
        <field.icon className="text-base" />
      </div>
      <input
        type="text"
        inputMode="numeric"
        pattern="\d*"
        value={dv}
        onChange={handleChange}
        onFocus={(e) => {
          setIsFocused(true);
          selectOnFocus(e);
        }}
        onBlur={handleBlur}
        className={`w-full bg-zinc-50 border rounded-lg pl-9 pr-16 py-2.5 outline-none transition-all font-semibold text-zinc-900 text-sm ${isFocused ? "border-primary ring-1 ring-primary/20" : "border-zinc-200 hover:border-zinc-300"}`}
      />
      <div className="absolute inset-y-0 right-0 flex items-center gap-0.5 pr-1">
        <button
          type="button"
          onClick={() => {
            const v = clamp((parseInt(dv, 10) || 0) - 1);
            setDv(v.toString());
            onChange(v);
          }}
          className="p-1 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-600 transition-colors"
        >
          <FaMinus className="text-[8px]" />
        </button>
        <button
          type="button"
          onClick={() => {
            const v = clamp((parseInt(dv, 10) || 0) + 1);
            setDv(v.toString());
            onChange(v);
          }}
          className="p-1 rounded bg-primary/10 hover:bg-primary/20 text-primary transition-colors"
        >
          <FaPlus className="text-[8px]" />
        </button>
      </div>
    </div>
  );
}

function CountInput({
  value,
  onChange,
  min = 0,
  max = 100,
  disabled = false,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const [isFocused, setIsFocused] = useState(false);
  const [dv, setDv] = useState(value.toString());
  useEffect(() => {
    setDv(value.toString());
  }, [value]);
  const clamp = (n: number) => Math.min(Math.max(n, min), max);
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const r = e.target.value;
    if (r === "") {
      setDv("");
      return;
    }
    const c = r.replace(/^0+/, "").replace(/[^\d]/g, "") || "0";
    const n = parseInt(c, 10);
    if (!isNaN(n)) {
      const v = clamp(n);
      setDv(v.toString());
      onChange(v);
    }
  };
  const handleBlur = () => {
    setIsFocused(false);
    const v = clamp(parseInt(dv, 10) || 0);
    setDv(v.toString());
    onChange(v);
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="\d*"
      value={dv}
      onChange={handleChange}
      disabled={disabled}
      readOnly={disabled}
      onFocus={(e) => {
        setIsFocused(true);
        selectOnFocus(e);
      }}
      onBlur={handleBlur}
      className={`w-full bg-zinc-50 border rounded-lg px-3 py-2.5 outline-none transition-all font-semibold text-zinc-900 text-center text-sm ${disabled ? "opacity-60 cursor-not-allowed" : ""} ${isFocused ? "border-primary ring-1 ring-primary/20" : "border-zinc-200 hover:border-zinc-300"}`}
    />
  );
}

interface UnitDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (unit: UnitFormValues) => void;
  editingUnit: UnitFormValues | null;
  availableAmenities: IAmenity[];
  showAmenityForm: () => void;
  userRole?: string;
  /** Property name — used to auto-fill the unit name when "Whole property" is toggled on. */
  propertyName?: string;
  /**
   * The listing's property type. An event centre is described by what it
   * seats, parks and powers rather than by bedrooms and kitchens, and it
   * carries its own rate card.
   */
  propertyType?: string;
}

export default function UnitDrawer({
  isOpen,
  onClose,
  onSave,
  editingUnit,
  availableAmenities,
  showAmenityForm,
  userRole,
  propertyName,
  propertyType,
}: UnitDrawerProps) {
  const isEventCentre = propertyType === PropertyType.EVENT_CENTRE;
  const [unit, setUnit] = useState<UnitFormValues>(() =>
    toDrawerUnit(editingUnit, isEventCentre),
  );
  const [hallError, setHallError] = useState<string | null>(null);
  // What the unit held when the drawer opened. An amenity of the other kind
  // (a hall's stay amenity) is offered, tagged, only because it is attached;
  // snapshotting here rather than reading the live selection keeps the chip
  // on screen after it is unticked, so the change can be undone before save.
  const [attachedAmenityNames, setAttachedAmenityNames] = useState<string[]>([]);

  const updateFee = (index: number, field: string, value: string | number | boolean) =>
    setUnit((prev) => ({
      ...prev,
      additional_fees: (prev.additional_fees ?? []).map((fee, i) =>
        i === index ? { ...fee, [field]: value } : fee,
      ),
    }));

  useEffect(() => {
    if (isOpen) {
      setUnit(toDrawerUnit(editingUnit, isEventCentre));
      setHallError(null);
      setAttachedAmenityNames(editingUnit?.amenityNames ?? []);
    }
  }, [isOpen, editingUnit, isEventCentre]);

  // Offer the listing's own kind; keep what is attached. In the create wizard
  // `availableAmenities` is already the scoped slice, so this changes nothing
  // there; in the edit view it is the full taxonomy plus the attached rows.
  const amenityScope: AmenityPickerScope = isEventCentre ? "VENUE" : "STAY";
  const amenityOptions = useMemo(
    () => amenityPickerOptions(availableAmenities ?? [], amenityScope, attachedAmenityNames),
    [availableAmenities, amenityScope, attachedAmenityNames],
  );

  const updateField = (field: string, value: any) => {
    // Toggling "Whole property" ON: lock count to 1 and auto-fill name if blank.
    // Toggling OFF: leave count where the user puts it next.
    if (field === "is_whole_property") {
      const isOn = Boolean(value);
      setUnit((prev) => ({
        ...prev,
        is_whole_property: isOn,
        count: isOn ? 1 : prev.count,
        name:
          isOn && !prev.name.trim()
            ? propertyName?.trim() || "Whole Property"
            : prev.name,
      }));
      return;
    }
    setUnit((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    if (!unit.name.trim()) return;
    // An empty caution fee means none; the API wants a number, not "".
    const caution_fee = moneyOrZero(unit.caution_fee);
    if (!isEventCentre) {
      onSave({ ...unit, caution_fee });
      return;
    }
    const problem = validateHall(unit);
    if (problem) {
      setHallError(problem);
      return;
    }
    // A hall is measured in seats, not bedrooms. The API derives the same
    // values; setting them here keeps the card on the Halls step honest.
    onSave({
      ...unit,
      caution_fee,
      price_per_night: String(headlineRate(unit)?.price ?? ""),
      bedroom_count: 0,
      living_room_count: 0,
      kitchen_count: 0,
      max_guests: Math.max(unit.seating_capacity || 0, unit.standing_capacity || 0, 1),
    });
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-40 transition-opacity"
          onClick={onClose}
        />
      )}
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-lg bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out overflow-hidden flex flex-col ${isOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-zinc-50 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-xl">
              <Icon
                icon="solar:buildings-bold-duotone"
                className="text-lg text-primary"
              />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                {isEventCentre
                  ? editingUnit ? "Edit Hall" : "Add a Hall or Space"
                  : editingUnit ? "Edit Unit" : "Add New Unit"}
              </h3>
              <p className="text-[10px] text-zinc-500">
                {isEventCentre
                  ? "Rates, hours, capacity and facilities"
                  : "Configure unit details"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-200 text-zinc-500 transition-colors"
          >
            <Icon icon="solar:close-circle-bold" className="text-xl" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Whole-property toggle — placed first because it changes how the
                        rest of the form (and the media step) behaves. */}
          <label
            htmlFor="unit-is-whole-property"
            className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
              unit.is_whole_property
                ? "border-primary bg-primary/5"
                : "border-zinc-200 bg-zinc-50 hover:border-zinc-300"
            }`}
          >
            <input
              id="unit-is-whole-property"
              type="checkbox"
              checked={unit.is_whole_property}
              onChange={(e) =>
                updateField("is_whole_property", e.target.checked)
              }
              className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
            />
            <span className="flex-1">
              <span className="text-xs font-bold text-zinc-900 block">
                {isEventCentre
                  ? "Guests hire the entire venue"
                  : "This unit is the whole property"}
              </span>
              <span className="text-[11px] text-zinc-500 block leading-snug">
                {isEventCentre
                  ? "Use this for an exclusive hire of every hall and space. Hiring it blocks the other halls at the same time, and its photos go in the venue gallery."
                  : "Use this when guests book the entire property exclusively. Photos go in the property gallery and only one unit is allowed."}
              </span>
            </span>
          </label>

          {/* Basic Info */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              Basic Information
            </h4>
            <div>
              <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                {isEventCentre ? "Hall Name" : "Unit Name"}{" "}
                <span className="text-primary">*</span>
              </label>
              <input
                type="text"
                placeholder={isEventCentre ? "e.g., Main Banquet Hall" : "e.g., Two-Bedroom Suite A"}
                value={unit.name}
                onChange={(e) => updateField("name", e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all text-sm"
              />
            </div>
            <div>
              <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                Description
              </label>
              <textarea
                maxLength={300}
                rows={2}
                placeholder="Brief description..."
                value={unit.description}
                onChange={(e) => updateField("description", e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-3 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all text-sm resize-none"
              />
            </div>
          </div>

          {!isEventCentre && (
            <>
          {/* Pricing */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              Pricing
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                  Price Per Night{" "}
                  <span className="text-primary">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    <TbCurrencyNaira className="text-base text-zinc-400" />
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={unit.price_per_night}
                    onFocus={selectOnFocus}
                    onChange={(e) =>
                      updateField("price_per_night", cleanNumberText(e.target.value, true))
                    }
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-8 pr-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all font-semibold text-sm"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                  Caution Fee
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    <TbCurrencyNaira className="text-base text-zinc-400" />
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={unit.caution_fee}
                    onFocus={selectOnFocus}
                    onChange={(e) =>
                      updateField("caution_fee", cleanNumberText(e.target.value, true))
                    }
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-8 pr-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all font-semibold text-sm"
                    placeholder="0.00"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-1 bg-zinc-900 rounded-xl py-3">
              <TbCurrencyNaira className="text-lg text-primary" />
              <span className="text-lg font-bold text-white tracking-tight">
                {formatMoney(
                  Number(unit.price_per_night || 0) +
                    Number(unit.caution_fee || 0),
                )}
              </span>
              <span className="text-xs text-zinc-400 ml-1">total package</span>
            </div>
          </div>

          {/* Configuration */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              Configuration
            </h4>
            <div className="grid grid-cols-2 gap-3">
              {CONFIG_FIELDS.map((field) => (
                <div key={field.id} className="space-y-1">
                  <label className="text-[8px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                    {field.label}
                  </label>
                  <NumberInput
                    field={field}
                    value={unit[field.id]}
                    onChange={(val) => updateField(field.id, val)}
                    min={0}
                    max={MAX_VALUES[field.id]}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end pt-2 border-t border-zinc-100">
              <div className="w-24">
                <label className="text-[8px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                  Units
                </label>
                <CountInput
                  value={unit.count}
                  onChange={(val) => updateField("count", val)}
                  min={1}
                  max={unit.is_whole_property ? 1 : MAX_VALUES.count}
                  disabled={unit.is_whole_property}
                />
              </div>
            </div>
          </div>

            </>
          )}

          {isEventCentre && (
            <>
          {/* Event centre: how the hall is hired, then what it holds. */}
          <HallFields
            value={unit}
            onChange={(patch) => {
              setHallError(null);
              setUnit((prev) => ({ ...prev, ...patch }));
            }}
            error={hallError}
          />

          <div>
            <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
              Caution Fee
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                <TbCurrencyNaira className="text-base text-zinc-400" />
              </div>
              <input
                type="text"
                inputMode="decimal"
                value={unit.caution_fee}
                onFocus={selectOnFocus}
                onChange={(e) =>
                  updateField("caution_fee", cleanNumberText(e.target.value, true))
                }
                className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-8 pr-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all font-semibold text-sm"
                placeholder="0.00"
              />
            </div>
            <p className="text-[11px] text-zinc-500 mt-1 ml-1">
              Refunded after the event, as agreed with the venue.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              Capacity &amp; Facilities
            </h4>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["seating_capacity", "Seated guests"],
                  ["standing_capacity", "Standing guests"],
                  ["car_park_spaces", "Car park spaces"],
                  ["bathroom_count", "Toilets / bathrooms"],
                ] as const
              ).map(([id, label]) => (
                <div key={id}>
                  <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                    {label}
                  </label>
                  <NumberField
                    min={0}
                    aria-label={label}
                    value={unit[id] ?? 0}
                    onChange={(n) => updateField(id, n)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all font-semibold text-sm"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                Power Supply
              </label>
              <select
                value={unit.power_supply_provision || ""}
                onChange={(e) =>
                  updateField("power_supply_provision", e.target.value)
                }
                className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2.5 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all text-sm"
              >
                <option value="">Select provision...</option>
                <option value="Grid only">Grid only</option>
                <option value="Generator backup">Generator backup</option>
                <option value="Grid and Generator">Grid and Generator</option>
                <option value="Inverter/solar">Inverter/solar</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
              <span className="text-[11px] text-zinc-500 pr-3">
                How many identical halls like this one? Each can be booked
                separately at the same time.
              </span>
              <div className="w-20 flex-shrink-0">
                <CountInput
                  value={unit.count}
                  onChange={(val) => updateField("count", val)}
                  min={1}
                  max={unit.is_whole_property ? 1 : MAX_VALUES.count}
                  disabled={unit.is_whole_property}
                />
              </div>
            </div>
          </div>

            </>
          )}

          {/* Additional fees — cleaning, security, and anything else the guest
              is charged on top. Mandatory ones land in every quote; the rest
              are offered as add-ons at checkout. */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                Additional Fees
              </h4>
              <button
                type="button"
                onClick={() =>
                  setUnit((prev) => ({
                    ...prev,
                    additional_fees: [
                      ...(prev.additional_fees ?? []),
                      { fee_name: "", fee_amount: 0, is_mandatory: false },
                    ],
                  }))
                }
                disabled={(unit.additional_fees ?? []).length >= 20}
                className="px-2 py-1 bg-primary/10 text-primary text-[10px] font-medium rounded-lg hover:bg-primary/20 transition-all flex items-center gap-1 disabled:opacity-40"
              >
                <FaPlus className="text-[7px]" /> ADD
              </button>
            </div>
            {(unit.additional_fees ?? []).map((fee, index) => (
              <div key={index} className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="text-[9px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                    Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Cleaning"
                    maxLength={100}
                    value={fee.fee_name}
                    onChange={(e) => updateFee(index, "fee_name", e.target.value)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-sm"
                  />
                </div>
                <div className="w-28">
                  <label className="text-[9px] font-medium text-zinc-500 uppercase tracking-wider ml-1">
                    Amount (₦)
                  </label>
                  <NumberField
                    decimal
                    min={0}
                    placeholder="0.00"
                    value={fee.fee_amount}
                    onChange={(n) => updateFee(index, "fee_amount", n)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-sm"
                  />
                </div>
                <label className="flex items-center gap-1 pb-2.5 text-[10px] text-zinc-600 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={fee.is_mandatory}
                    onChange={(e) =>
                      updateFee(index, "is_mandatory", e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  Required
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setUnit((prev) => ({
                      ...prev,
                      additional_fees: (prev.additional_fees ?? []).filter(
                        (_, i) => i !== index,
                      ),
                    }))
                  }
                  className="p-2 mb-1 text-red-500 bg-red-50 rounded-lg hover:bg-red-100"
                >
                  <Icon icon="solar:trash-bin-trash-bold" className="text-sm" />
                </button>
              </div>
            ))}
            {(unit.additional_fees ?? []).length === 0 && (
              <p className="text-[11px] text-zinc-500 bg-zinc-50 border border-dashed border-zinc-200 rounded-lg py-3 text-center">
                No additional fees.
              </p>
            )}
          </div>

          {/* Discounts — per-unit overrides of the property's policies.
              Off means "use the property's", not "no discount": the API reads
              a null column as inherit, which is why the editor clears to null
              rather than storing {is_active:false}. */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
              {isEventCentre ? "Discount (this hall)" : "Discounts (this unit)"}
            </h4>
            <DiscountPolicyEditor
              compact
              title={isEventCentre ? "Multi-Day Discount" : "Long-Stay Discount"}
              description={
                isEventCentre
                  ? "Overrides the venue's multi-day discount for this hall only. Applies to full-day hires."
                  : "Overrides the property's long-stay policy for this unit only."
              }
              inheritNote={
                isEventCentre
                  ? "Using the venue's multi-day discount."
                  : "Using the property's long-stay policy."
              }
              unitWord={isEventCentre ? "day" : "night"}
              allowedTypes={[{ label: "Fixed Amount", value: DiscountType.FIXED }]}
              value={unit.long_stay_discount_policy}
              onChange={(next: IDiscountPolicy | null) =>
                updateField("long_stay_discount_policy", next)
              }
            />
            {!isEventCentre && (
            <DiscountPolicyEditor
              compact
              title="Extension Discount"
              description="Overrides the property's extension policy for this unit only."
              inheritNote="Using the property's extension policy."
              allowedTypes={[
                { label: "Percentage (%)", value: DiscountType.PERCENTAGE },
              ]}
              value={unit.extension_discount_policy}
              onChange={(next: IDiscountPolicy | null) =>
                updateField("extension_discount_policy", next)
              }
            />
            )}
          </div>

          {/* Amenities */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                Amenities
              </h4>
              {userRole === UserRole.ADMIN && (
                <button
                  type="button"
                  onClick={showAmenityForm}
                  className="px-2 py-1 bg-primary/10 text-primary text-[10px] font-medium rounded-lg hover:bg-primary/20 transition-all flex items-center gap-1"
                >
                  <FaPlus className="text-[7px]" /> ADD
                </button>
              )}
            </div>
            <div className="bg-zinc-50 border border-zinc-100 rounded-lg p-3 max-h-40 overflow-y-auto">
              <AmenityPicker
                options={amenityOptions}
                selected={unit.amenityNames}
                scope={amenityScope}
                onChange={(val) => updateField("amenityNames", [...val])}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 px-6 py-4 border-t border-zinc-200 bg-zinc-50 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-10 border border-zinc-200 text-zinc-600 text-xs font-semibold rounded-xl hover:bg-zinc-100 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!unit.name.trim() || (!isEventCentre && !unit.price_per_night)}
            className="flex-1 h-10 bg-primary text-white text-xs font-semibold rounded-xl hover:bg-primary/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Icon icon="solar:check-read-bold" className="text-sm" />
            {isEventCentre
              ? editingUnit ? "Update Hall" : "Add Hall"
              : editingUnit ? "Update Unit" : "Add Unit"}
          </button>
        </div>
      </div>
    </>
  );
}
