import { MESSAGES } from '@/src/lib/messages';
import { Dispatch, SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import { IPropertyMedia, IPropertyUnit, IUpdatePropertyUnit, MediaType, PropertyType } from "../types";
import { useDispatch } from "react-redux";
import { useAuth } from "@/src/hooks/useAuth";
import { AssignUnitAmenities, DeletePropertyUnit, GetSinglePropertyUnit, UpdatePropertyUnit, UploadPropertyUnitMedia, DeleteUnitMedia } from "@/src/lib/request-handlers/unitMgt";
import { useFormik } from "formik";
import { FaPlus, FaRegBuilding } from "react-icons/fa";
import AmenityPicker from "../AmenityPicker";
import { AmenityPickerScope, amenityIdsForNames, amenityPickerOptions, mergeAmenities } from "../amenitySelection";
import { showAlert } from "@/src/lib/slices/alertDialogSlice";
import Image from "next/image";
import { PriceTagIcon, TrashIcon } from "../../icons";
import CustomDropzone from "../../ui/CustomDropzone";
import CustomCheckbox from "../../ui/customCheckbox";
import { IoBedOutline, IoCloudUploadOutline } from "react-icons/io5";
import { UserRole } from "@/src/lib/enums";
import { TbCurrencyNaira, TbToolsKitchen } from "react-icons/tb";
import { formatMoney } from "@/src/lib/utils";
import { PiBathtub } from "react-icons/pi";
import { LuSofa, LuUsers } from "react-icons/lu";
import Spinner from "../../ui/Spinner";
import toast from "react-hot-toast";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import { GetAmenities, GetSingleProperty } from "@/src/lib/request-handlers/propertyMgt";
import { Icon } from "@iconify/react/dist/iconify.js";
import HallFields from "../HallFields";
import { HallForm, hallFormFromUnit, hallPayload, isVenue, validateHall } from "../venue";
import NumberField, { cleanNumberText, editableMoney, moneyOrZero, selectOnFocus } from "../numberInput";
import {
    CATEGORY_LABELS,
    HALL_OPTIONAL_CATEGORIES,
    HALL_REQUIRED_CATEGORIES,
    PropertyMediaCategory,
} from "../create-wizard/types";
import { usePermissions } from "@/src/hooks/usePermissions";

export default function EditUnitView({
    handleEditMode,
    unitData, 
    propertyId,
    unitId,
}: {
    handleEditMode: Dispatch<SetStateAction<boolean>>,
    unitData: IPropertyUnit,
    propertyId: string | number,
    unitId: string | number,
}) {
    const { data: unitDetails, isLoading } = GetSinglePropertyUnit(propertyId, unitId)
    const { data: propertyData } = GetSingleProperty(propertyId);
    const propertyIsVenue = isVenue(
        propertyData?.data?.data?.property_type ?? propertyData?.data?.data?.propertyType,
    );
    // The whole taxonomy: the picker scopes what it OFFERS itself. Fetching
    // the scoped slice here is the same bug EditPropertyView had — a hall's
    // attached stay amenities could not be resolved to ids and were silently
    // detached on save. See amenitySelection.ts.
    const { data: fetchedAmenites } = GetAmenities();
    const [unit, setUnit] = useState<IPropertyUnit>(unitData);
    const dispatch = useDispatch();
    const { mutate, isPending } = UpdatePropertyUnit();
    const { mutate: deleteMutation, isPending: deleteIsPending } = DeletePropertyUnit()
    const { mutate: uploadMedia, data: uploadData, isPending: uploadedMediaPending } = UploadPropertyUnitMedia();
    const { mutate: deleteMedia } = DeleteUnitMedia();
    const { user } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();

    const [media, setMedia] = useState<IPropertyMedia[]>(unitData?.media ?? [])
    const [uploadedMedia, setUploadedMedia] = useState<File[]>([])
    const uploadRef = useRef<{ url: string; file: File }[]>([]);
    const { mutate: assignAmenity } = AssignUnitAmenities();

    const loadedProperty = propertyData?.data?.data;
    const isEventCentre = loadedProperty?.propertyType === PropertyType.EVENT_CENTRE || loadedProperty?.property_type === PropertyType.EVENT_CENTRE;

    // A hall's rate card, hours and same-day rule, edited with the same
    // component the listing wizard uses.
    const [hall, setHall] = useState<HallForm>(() => hallFormFromUnit(unitData));
    const [hallError, setHallError] = useState<string | null>(null);
    const [hallPhotoCategory, setHallPhotoCategory] = useState<PropertyMediaCategory>(
        PropertyMediaCategory.HALL_INTERIOR,
    );

    useEffect(() => {
        setUnit(unitDetails?.data?.data)
        setMedia(unitDetails?.data?.data?.media)
        if (unitDetails?.data?.data) setHall(hallFormFromUnit(unitDetails.data.data))
    }, [unitDetails])

    // Taxonomy first (it carries each amenity's scope), then the unit's own
    // rows, which only stand in for an amenity the taxonomy lacks or has not
    // loaded yet. Names resolve to ids against all of it, so an attached
    // amenity survives a save whatever its scope.
    const knownAmenities = useMemo(
        () => mergeAmenities(fetchedAmenites?.data?.data, unit?.amenities),
        [fetchedAmenites, unit],
    );
    const amenityScope: AmenityPickerScope = propertyIsVenue ? "VENUE" : "STAY";
    const attachedAmenityNames = useMemo(
        () => (unit?.amenities ?? []).map((a) => a.name),
        [unit],
    );
    const amenityOptions = useMemo(
        () => amenityPickerOptions(knownAmenities, amenityScope, attachedAmenityNames),
        [knownAmenities, amenityScope, attachedAmenityNames],
    );

    const removeParam = (param: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete(param); // Remove the specified query param

        const newQueryString = params.toString();
        router.push(newQueryString ? `?${newQueryString}` : pathname, { scroll: false });
    };



    const { isReceptionist } = usePermissions();
    const formik = useFormik({
        initialValues: {
            name: unit?.name ?? "",
            description: unit?.description ?? "",
            pricePerNight: unit?.pricePerNight ?? unit?.price_per_night ?? "0.00",
            eventPricePerHour: unit?.eventPricePerHour ?? (unit as any)?.event_price_per_hour ?? "0.00",
            eventPricePerHalfDay: unit?.eventPricePerHalfDay ?? (unit as any)?.event_price_per_half_day ?? "0.00",
            // Zero shows as an empty field, so typing a fee doesn't append to "0.00".
            cautionFee: editableMoney(unit?.cautionFee ?? unit?.caution_fee),
            maxGuests: unit?.maxGuests ?? unit?.max_guests ?? 0,
            count: unit?.count ?? 0,
            isWholeProperty: unit?.isWholeProperty ?? unit?.is_whole_property ?? false,
            bedroomCount: unit?.bedroomCount ?? unit?.bedroom_count ?? 0,
            livingRoomCount: unit?.livingRoomCount ?? unit?.living_room_count ?? 0,
            kitchenCount: unit?.kitchenCount ?? unit?.kitchen_count ?? 0,
            bathroomCount: unit?.bathroomCount ?? unit?.bathroom_count ?? 0,
            seatingCapacity: unit?.seatingCapacity ?? unit?.seating_capacity ?? 0,
            standingCapacity: unit?.standingCapacity ?? unit?.standing_capacity ?? 0,
            carParkSpaces: unit?.carParkSpaces ?? unit?.car_park_spaces ?? 0,
            powerSupplyProvision: unit?.powerSupplyProvision ?? (unit as any)?.power_supply_provision ?? "",
            additionalFees: (unit as any)?.additionalFees ?? (unit as any)?.additional_fees ?? [],
            amenities: (unit?.amenities || []).map((el: any) => el.id),
            amenityNames: (unit?.amenities || []).map((el: any) => el.name),
        },
        enableReinitialize: true,
        onSubmit: (values) => {
            const sortedAmenities = amenityIdsForNames(knownAmenities, values.amenityNames);
            if (isEventCentre) {
                const problem = validateHall(hall);
                if (problem) {
                    setHallError(problem);
                    toast.error(problem);
                    return;
                }
            }

            const updatePayload: IUpdatePropertyUnit = {
                name: values.name,
                description: values.description,
                price_per_night: values.pricePerNight,
                caution_fee: moneyOrZero(values.cautionFee),
                max_guests: values.maxGuests,
                count: values.count,
                is_whole_property: Boolean(values.isWholeProperty),
                bedroom_count: values.bedroomCount,
                living_room_count: values.livingRoomCount,
                kitchen_count: values.kitchenCount,
                bathroom_count: values.bathroomCount,
                seating_capacity: isEventCentre ? values.seatingCapacity : undefined,
                standing_capacity: isEventCentre ? values.standingCapacity : undefined,
                car_park_spaces: isEventCentre ? values.carParkSpaces : undefined,
                power_supply_provision: isEventCentre ? values.powerSupplyProvision : undefined,
                additional_fees: values.additionalFees,
                amenities: sortedAmenities,
                // A hall: rates (an unticked one is cleared), hours, sessions
                // and the same-day rule, with the headline price and zero room
                // counts the API also derives.
                ...(isEventCentre
                    ? {
                        ...hallPayload(hall),
                        max_guests: Math.max(values.seatingCapacity || 0, values.standingCapacity || 0, 1),
                    }
                    : {}),
            };
            mutate({
                propertyId: String(unit?.propertyId || propertyId),
                unitId: String(unit?.id || unitId),
                payload: updatePayload,
            },
                {
                    onSuccess: () => {
                        toast.success(MESSAGES.MSG_UNIT_UPDATED_SUCCESSFULLY, {
                            duration: 6000,
                            style: {
                                maxWidth: '500px',
                                width: 'max-content'
                            }
                        })
                        removeParam('edit');
                        handleEditMode(false);
                    },
                    onError: () =>
                        toast.error(MESSAGES.MSG_FAILED_TO_UPDATE_UNIT, {
                            duration: 6000,
                            style: {
                                maxWidth: '500px',
                                width: 'max-content'
                            }
                        })
                })
        },
    });

    const handleDeleteImage = (id: string) => {
        dispatch(
            showAlert({
                title: "Are you sure?",
                description: `This action cannot be undone. This will permanently delete the image.`,
                confirmText: "Delete",
                cancelText: "Cancel",
                onConfirm: () => {
                    deleteMedia({
                        propertyId,
                        unitId,
                        mediaId: id
                    }, {
                        onSuccess: () => {
                            toast.success(MESSAGES.MSG_IMAGE_DELETED_SUCCESSFULLY);
                        },
                        onError: (error: any) => {
                            toast.error(error?.response?.data?.detail || "Failed to delete image");
                        }
                    });
                },
            })
        );
    }

    const handleDelete = () => {
        dispatch(
            showAlert({
                title: "Are you sure?",
                description: "This action cannot be undone. This will permanently delete this property unit.",
                confirmText: "Delete",
                cancelText: "Cancel",
                onConfirm: () => {
                    deleteMutation(
                        { propertyId: String(unit?.propertyId || propertyId), unitId: String(unit?.id || unitId) },
                        {
                            onSuccess: (response) => {
                                removeParam('edit')
                                toast.success(response?.data?.message, {
                                    duration: 6000,
                                    style: {
                                        maxWidth: '500px',
                                        width: 'max-content'
                                    }
                                });

                                router.push(PAGE_ROUTES.dashboard.propertyManagement.allProperties.details(unit.propertyId))
                            },
                            onError: () =>
                                toast.error(MESSAGES.MSG_SOMETHING_WENT_WRONG, {
                                    duration: 6000,
                                    style: {
                                        maxWidth: '500px',
                                        width: 'max-content'
                                    }
                                }),
                        }
                    )
                },
            })
        );
    };


    useEffect(() => {
        if (uploadData?.data) {
            // Response shape: { data: { message, data: [{id, media_url, ...}, ...] }, status }
            const newMedia = uploadData.data?.data ?? uploadData.data;
            const mediaArray = Array.isArray(newMedia) ? newMedia : [newMedia];
            setMedia((prev) => [...prev, ...mediaArray]);
            if (uploadData.status === 201) {
                setUploadedMedia([]);
                uploadRef.current.forEach(({ url }) => URL.revokeObjectURL(url));
                uploadRef.current = [];
            }
        }
    }, [uploadData]);

    return (
        <div className="relative">
            {/* Header section remains similar but refined */}
            <div className="flex items-center justify-between mb-8">
                <div className="space-y-1">
                    <h2 className="text-2xl font-bold text-zinc-900 tracking-tight">Edit Unit Details</h2>
                    <p className="text-sm font-medium text-zinc-500">Update the features, pricing, and media for {unitData?.name}</p>
                </div>
                <div className="p-2.5 bg-primary/10 rounded-xl">
                    <Icon icon="solar:pen-new-square-bold-duotone" className="text-2xl text-primary" />
                </div>
            </div>

            <form
                id="edit-unit-form"
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pb-20"
                onSubmit={(e) => { e.preventDefault(); formik.handleSubmit(); }}
            >
                {/* Main Form Content - Left Side */}
                <div className="lg:col-span-8 space-y-8">
                    {/* Basic Information Section */}
                    <div className="bg-white border border-zinc-200 rounded-3xl p-8 space-y-6 shadow-sm">
                        <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                            <Icon icon="solar:info-circle-bold-duotone" className="text-xl text-primary" />
                            Basic Information
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="md:col-span-2 space-y-2">
                                <label htmlFor="name" className="text-xs font-bold text-zinc-500 uppercase tracking-wider ml-1">Unit Name</label>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-zinc-400">
                                        <FaRegBuilding />
                                    </div>
                                    <input
                                        id="name"
                                        type="text"
                                        placeholder="e.g. Penthouse Suite"
                                        value={formik.values.name}
                                        onChange={formik.handleChange}
                                        className="w-full bg-zinc-50 border border-zinc-200 rounded-2xl pl-12 pr-4 py-3.5 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-medium"
                                    />
                                </div>
                            </div>
                            <div className="md:col-span-2 space-y-2">
                                <label htmlFor="description" className="text-xs font-bold text-zinc-500 uppercase tracking-wider ml-1">Description</label>
                                <div className="relative">
                                    <textarea
                                        id="description"
                                        maxLength={300}
                                        rows={4}
                                        placeholder="Provide a compelling description of this unit..."
                                        value={formik.values.description}
                                        onChange={formik.handleChange}
                                        className="w-full bg-zinc-50 border border-zinc-200 rounded-2xl p-4 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-medium resize-none"
                                    />
                                    <div className="absolute bottom-3 right-3 text-[10px] font-bold text-zinc-400">
                                        {formik.values.description.length}/300
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* How the hall is hired (event centres) */}
                    {isEventCentre && (
                        <div className="bg-white border border-zinc-200 rounded-3xl p-6 shadow-sm">
                            <HallFields
                                value={hall}
                                onChange={(patch) => {
                                    setHallError(null);
                                    setHall((prev) => ({ ...prev, ...patch }));
                                }}
                                error={hallError}
                            />
                        </div>
                    )}

                    {/* Configurations Section */}
                    <div className="bg-white border border-zinc-200 rounded-3xl p-8 space-y-6 shadow-sm">
                        <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                            <Icon icon="solar:widget-3-bold-duotone" className="text-xl text-primary" />
                            Unit Configuration
                        </h3>

                        {/* Contextual Help Banner */}
                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
                            <div className="flex items-start gap-3">
                                <Icon icon="solar:info-circle-bold" className="text-blue-600 text-xl flex-shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-sm font-bold text-blue-900">Unit Template Settings</p>
                                    <p className="text-xs text-blue-700 mt-1">
                                        These settings apply to <strong>{formik.values.name || 'this unit'}</strong> and all <strong>{formik.values.count || 0}</strong> identical instances of this unit.
                                    </p>
                                </div>
                            </div>
                        </div>
                        {/* Room Configuration Grid */}
                        <div className={`grid gap-4 ${isEventCentre ? 'grid-cols-1 md:grid-cols-1' : 'grid-cols-2 md:grid-cols-4'}`}>
                            {[
                                ...(isEventCentre ? [] : [
                                    { id: 'bedroomCount', label: 'Bedrooms', icon: IoBedOutline },
                                    { id: 'kitchenCount', label: 'Kitchens', icon: TbToolsKitchen }
                                ]),
                                { id: 'bathroomCount', label: isEventCentre ? 'Toilets/Baths' : 'Bathrooms', icon: PiBathtub },
                                ...(isEventCentre ? [] : [
                                    { id: 'livingRoomCount', label: 'Living Rooms', icon: LuSofa }
                                ]),
                            ].map((field) => (
                                <div key={field.id} className="space-y-2">
                                    <label htmlFor={field.id} className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">
                                        {field.label}
                                    </label>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-zinc-400">
                                            <field.icon className="text-lg" />
                                        </div>
                                        <NumberField
                                            id={field.id}
                                            min={0}
                                            value={formik.values[field.id as keyof typeof formik.initialValues] as number}
                                            onChange={(n) => formik.setFieldValue(field.id, n)}
                                            className="w-full bg-zinc-50 border border-zinc-200 rounded-xl pl-11 pr-3 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        {/* Event Centre Specific Capacities */}
                        {isEventCentre && (
                            <div className="grid gap-4 grid-cols-1 md:grid-cols-3 mt-4">
                                {[
                                    { id: 'seatingCapacity', label: 'Seating Capacity', icon: LuUsers },
                                    { id: 'standingCapacity', label: 'Standing Capacity', icon: LuUsers },
                                    { id: 'carParkSpaces', label: 'Car Park Spaces', icon: IoBedOutline },
                                ].map((field) => (
                                    <div key={field.id} className="space-y-2">
                                        <label htmlFor={field.id} className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">
                                            {field.label}
                                        </label>
                                        <div className="relative group">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-zinc-400">
                                                <field.icon className="text-lg" />
                                            </div>
                                            <NumberField
                                                id={field.id}
                                                min={0}
                                                value={formik.values[field.id as keyof typeof formik.initialValues] as number}
                                                onChange={(n) => formik.setFieldValue(field.id, n)}
                                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl pl-11 pr-3 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Capacity & Count Section */}
                        <div className="pt-4 border-t border-zinc-100">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Max Guests */}
                                {!isEventCentre && (
                                    <div className="space-y-2">
                                        <label htmlFor="maxGuests" className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">
                                            Max Guests (per unit)
                                        </label>
                                        <p className="text-[9px] text-zinc-400 ml-1 -mt-1">Max capacity for ONE unit instance</p>
                                        <div className="relative group">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-zinc-400">
                                                <LuUsers className="text-lg" />
                                            </div>
                                            <NumberField
                                                id="maxGuests"
                                                min={0}
                                                value={formik.values.maxGuests}
                                                onChange={(n) => formik.setFieldValue('maxGuests', n)}
                                                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl pl-11 pr-3 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Unit Count */}
                                <div className="space-y-2">
                                    <label htmlFor="count" className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1 flex items-center gap-1.5">
                                        <Icon icon="solar:copy-bold-duotone" className="text-primary text-sm" />
                                        Number of Identical Units
                                    </label>
                                    <p className="text-[9px] text-zinc-400 ml-1 -mt-1">How many instances of this unit template exist</p>
                                    <NumberField
                                        id="count"
                                        min={0}
                                        value={formik.values.count}
                                        onChange={(newCount) => {
                                            formik.setFieldValue('count', newCount);
                                            // Auto-uncheck whole property if count > 0
                                            if (newCount > 0 && formik.values.isWholeProperty) {
                                                formik.setFieldValue('isWholeProperty', false);
                                            }
                                        }}
                                        disabled={formik.values.isWholeProperty}
                                        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900 disabled:opacity-50 disabled:cursor-not-allowed"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="pt-4 mt-2 border-t border-zinc-100">
                            <div className="flex items-start gap-3">
                                <CustomCheckbox
                                    label="This unit represents the whole property"
                                    checked={formik.values.isWholeProperty}
                                    disabled={formik.values.count > 0}
                                    onChange={(val: boolean) => {
                                        formik.setFieldValue("isWholeProperty", val);
                                        // Auto-set count to 0 if whole property is checked
                                        if (val && formik.values.count > 0) {
                                            formik.setFieldValue('count', 0);
                                        }
                                    }}
                                />
                                {formik.values.count > 0 && (
                                    <p className="text-[9px] text-amber-600 mt-1">Cannot be checked when unit count is greater than 0</p>
                                )}
                            </div>
                        </div>

                        {/* Power Supply Provision */}
                        {isEventCentre && (
                            <div className="pt-4 mt-2 border-t border-zinc-100">
                                <div className="space-y-2 w-full md:w-1/2">
                                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1 block mb-2">
                                        Power Supply Provision
                                    </label>
                                    <select
                                        value={formik.values.powerSupplyProvision || ""}
                                        onChange={(e) => formik.setFieldValue("powerSupplyProvision", e.target.value)}
                                        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                    >
                                        <option value="" disabled>Select provision...</option>
                                        <option value="Grid only">Grid only</option>
                                        <option value="Generator backup">Generator backup</option>
                                        <option value="Grid and Generator">Grid and Generator</option>
                                        <option value="Inverter/solar">Inverter/solar</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        {/* Amenities Section */}
                        <div className="bg-white border border-zinc-200 rounded-3xl p-8 space-y-6 shadow-sm">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                                    <Icon icon="solar:star-bold-duotone" className="text-xl text-primary" />
                                    Amenities
                                </h3>
                                {user?.role === UserRole.ADMIN && (
                                    <button type="button" className="text-[10px] font-bold text-primary hover:text-primary/70 transition-colors flex items-center gap-1">
                                        <FaPlus className="text-[8px]" /> ADD CUSTOM AMENITY
                                    </button>
                                )}
                            </div>
                            <div className="bg-zinc-50/50 border border-zinc-100 rounded-2xl p-6">
                                <AmenityPicker
                                    options={amenityOptions}
                                    selected={formik.values.amenityNames}
                                    scope={amenityScope}
                                    onChange={(val) => formik.setFieldValue("amenityNames", [...val])}
                                />
                            </div>
                        </div>

                        {/* Additional Fees */}
                        <div className="bg-white border border-zinc-200 rounded-3xl p-8 space-y-6 shadow-sm">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                                    <Icon icon="solar:wallet-money-bold-duotone" className="text-xl text-primary" />
                                    Additional Fees (Optional)
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const currentFees = formik.values.additionalFees || [];
                                        formik.setFieldValue("additionalFees", [
                                            ...currentFees,
                                            { fee_name: "", fee_amount: 0, is_mandatory: false }
                                        ]);
                                    }}
                                    className="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors"
                                >
                                    + Add Fee
                                </button>
                            </div>

                            {formik.values.additionalFees?.map((fee: any, index: number) => (
                                <div key={index} className="flex flex-col sm:flex-row gap-4 items-end border-b border-zinc-100 pb-4 mb-4">
                                    <div className="w-full sm:w-1/3 space-y-2">
                                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">Fee Name</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Security Fee"
                                            value={fee.fee_name}
                                            onChange={(e) => formik.setFieldValue(`additionalFees.${index}.fee_name`, e.target.value)}
                                            className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                        />
                                    </div>
                                    <div className="w-full sm:w-1/3 space-y-2">
                                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1">Amount (₦)</label>
                                        <NumberField
                                            decimal
                                            min={0}
                                            placeholder="0.00"
                                            value={fee.fee_amount}
                                            onChange={(n) => formik.setFieldValue(`additionalFees.${index}.fee_amount`, n)}
                                            className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-bold text-zinc-900"
                                        />
                                    </div>
                                    <div className="w-full sm:w-1/6 pb-3">
                                        <CustomCheckbox
                                            label="Mandatory"
                                            checked={fee.is_mandatory}
                                            onChange={(val: boolean) => formik.setFieldValue(`additionalFees.${index}.is_mandatory`, val)}
                                        />
                                    </div>
                                    <div className="pb-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newFees = [...(formik.values.additionalFees || [])];
                                                newFees.splice(index, 1);
                                                formik.setFieldValue("additionalFees", newFees);
                                            }}
                                            className="p-3 text-red-500 bg-red-50 rounded-xl hover:bg-red-100 transition-colors"
                                        >
                                            <Icon icon="solar:trash-bin-trash-bold" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                            {(!formik.values.additionalFees || formik.values.additionalFees.length === 0) && (
                                <div className="text-center py-6 text-sm text-zinc-500 bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
                                    No additional fees added. Click "+ Add Fee" to add one.
                                </div>
                            )}
                        </div>

                        {/* Media Section */}
                        <div className="bg-white border border-zinc-200 rounded-3xl p-8 space-y-6 shadow-sm">
                            <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                                <Icon icon="solar:camera-bold-duotone" className="text-xl text-primary" />
                                Gallery & Media
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                {media?.map((el, index) => (
                                    <div key={index} className="relative aspect-video rounded-xl overflow-hidden group shadow-sm border border-zinc-100">
                                        {(el.media_type || el.mediaType) === 'VIDEO' ? (
                                            <video
                                                src={el.media_url || el.mediaUrl || ""}
                                                muted
                                                preload="metadata"
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        ) : (
                                            <Image
                                                src={el.media_url || el.mediaUrl || "/png/placeholder.png"}
                                                alt={`unit_img_${index}`}
                                                fill
                                                className="object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        )}
                                        <div
                                            onClick={() => handleDeleteImage(el.id)}
                                            className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center cursor-pointer"
                                        >
                                            <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-transform">
                                                <TrashIcon className="w-4" color="white" />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-8">
                                {isEventCentre && (
                                    <div className="mb-3">
                                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider ml-1 block mb-1">
                                            These photos show
                                        </label>
                                        <select
                                            value={hallPhotoCategory}
                                            onChange={(e) => setHallPhotoCategory(e.target.value as PropertyMediaCategory)}
                                            className="w-full md:w-1/2 bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 focus:border-primary outline-none text-sm"
                                        >
                                            {[...HALL_REQUIRED_CATEGORIES, ...HALL_OPTIONAL_CATEGORIES].map((cat) => (
                                                <option key={cat} value={cat}>{CATEGORY_LABELS[cat]}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <CustomDropzone
                                    onDrop={setUploadedMedia}
                                    multiple
                                    previewsRef={uploadRef}
                                />
                                {uploadedMedia.length > 0 && (
                                    <button
                                        onClick={(e) => {
                                            e.preventDefault();
                                            const formData = new FormData();
                                            uploadedMedia.forEach(file => formData.append("media_file", file));
                                            formData.append("media_type", MediaType.IMAGE);
                                            formData.append("is_featured", "true");
                                            if (isEventCentre) formData.append("category", hallPhotoCategory);
                                            uploadMedia({ propertyId: String(propertyId), unitId: String(unitId), payload: formData }, {
                                                onSuccess: () => toast.success(MESSAGES.MSG_MEDIA_UPLOADED_SUCCESSFULLY),
                                                onError: (error: any) => toast.error(error?.response?.data?.detail || MESSAGES.MSG_UPLOAD_FAILED)
                                            });
                                        }}
                                        disabled={uploadedMediaPending}
                                        className="mt-4 flex items-center gap-2 px-6 py-3 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50"
                                    >
                                        {uploadedMediaPending ? <Spinner /> : <><IoCloudUploadOutline className="text-lg" /> UPLOAD NEW MEDIA</>}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Sidebar Sticky Content - Right Side */}
                    <div className="lg:col-span-4 space-y-8 sticky top-8">
                        {/* Pricing Strategy Card */}
                        <div className="bg-zinc-900 rounded-[2.5rem] p-8 text-white shadow-xl shadow-zinc-900/20 relative overflow-hidden group border border-zinc-800">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-[80px] -mr-32 -mt-32" />

                            <h3 className="text-lg font-bold mb-8 flex items-center gap-2 relative z-10">
                                <Icon icon="solar:tag-bold-duotone" className="text-xl text-primary" />
                                {isEventCentre ? "Caution Fee" : "Pricing Strategy"}
                            </h3>

                            <div className="space-y-6 relative z-10">
                                {!isEventCentre && (
                                <div className="space-y-2">
                                    <label htmlFor="price-per-night" className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Price Per Night</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-3 flex items-center h-full pointer-events-none">
                                            <TbCurrencyNaira className="text-2xl text-zinc-600 group-focus-within/input:text-primary transition-colors" />
                                        </div>
                                        <input
                                            id="price-per-night"
                                            type="text"
                                            inputMode="decimal"
                                            value={formik.values.pricePerNight}
                                            onFocus={selectOnFocus}
                                            onChange={(e) => formik.setFieldValue('pricePerNight', cleanNumberText(e.target.value, true))}
                                            className="w-full bg-white/[0.04] border border-white/10 rounded-2xl pl-12 pr-4 py-4 focus:bg-white/[0.08] focus:border-primary/50 outline-none transition-all font-bold text-2xl text-white placeholder:text-zinc-800"
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>

                                )}

                                <div className="space-y-2">
                                    <label htmlFor="caution-fee" className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest ml-1">Caution Fee (Refundable)</label>
                                    <div className="relative group/input">
                                        <div className="absolute inset-y-0 left-3 flex items-center h-full pointer-events-none">
                                            <TbCurrencyNaira className="text-2xl text-zinc-600 group-focus-within/input:text-primary transition-colors" />
                                        </div>
                                        <input
                                            id="caution-fee"
                                            type="text"
                                            inputMode="decimal"
                                            value={formik.values.cautionFee}
                                            onFocus={selectOnFocus}
                                            onChange={(e) => formik.setFieldValue('cautionFee', cleanNumberText(e.target.value, true))}
                                            className="w-full bg-white/[0.04] border border-white/10 rounded-2xl pl-12 pr-4 py-4 focus:bg-white/[0.08] focus:border-primary/50 outline-none transition-all font-bold text-2xl text-white placeholder:text-zinc-800"
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>

                                {!isEventCentre && (
                                <div className="pt-6 border-t border-white/10">
                                    <div className="flex flex-col items-center text-center">
                                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-2">Total Revenue Display</p>
                                        <div className="flex items-center justify-center gap-1">
                                            <TbCurrencyNaira className="text-3xl text-primary" />
                                            <span className="text-4xl font-bold tracking-tight text-white">
                                                {formatMoney(Number(formik.values.pricePerNight) + Number(formik.values.cautionFee))}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                )}
                            </div>
                        </div>

                        {/* Static Action Buttons Card */}
                        <div className="bg-white border border-zinc-200 rounded-3xl p-6 shadow-sm space-y-4">
                            <button
                                form="edit-unit-form"
                                type="submit"
                                disabled={isPending}
                                className="w-full h-14 bg-primary text-white text-sm font-bold rounded-2xl hover:bg-primary/90 hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {isPending ? <Spinner /> : <><Icon icon="solar:check-read-bold" className="text-lg" /> SAVE CHANGES</>}
                            </button>

                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => { removeParam('edit'); handleEditMode(false); }}
                                    className="h-12 border border-zinc-200 text-zinc-600 text-[11px] font-bold rounded-xl hover:bg-zinc-50 transition-all uppercase tracking-wider"
                                >
                                    CANCEL
                                </button>
                                {/* Deleting a unit is never a receptionist's. */}
                                {!isReceptionist && (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    className="h-12 border border-red-100 bg-red-50 text-red-600 text-[11px] font-bold rounded-xl hover:bg-red-500 hover:text-white transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider"
                                >
                                    <TrashIcon className="w-3.5" color="currentColor" /> DELETE UNIT
                                </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
}