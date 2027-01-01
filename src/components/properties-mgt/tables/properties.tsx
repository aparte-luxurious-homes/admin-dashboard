'use client'

import { MESSAGES } from '@/src/lib/messages';
import { RECEPTIONIST_PERMISSIONS, actingOwnerId, deskCan, effectiveRole } from "@/src/lib/receptionist";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTableState } from "@/src/hooks/useTableState";
import { ArrowIcon, DotsIcon, FilterIcon, PrinterIcon, SearchIcon, TrashIcon } from "../../icons";
import { useRouter } from "next/navigation";
import { IProperty, PropertyType } from "../types";
import { GetAllProperties, DeleteProperty } from "@/src/lib/request-handlers/propertyMgt";
import Loader from "../../loader";
import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import { BookingBadge } from "../../badge";
import { formatDate } from "@/src/lib/utils";
import TablePagination from "../../TablePagination";
import { LuEye, LuTrash2 } from "react-icons/lu";
import { HiOutlinePencilAlt } from "react-icons/hi";
import { FiPlus } from "react-icons/fi";
import Link from "next/link";
import { Icon } from "@iconify/react/dist/iconify.js";
import { useAuth } from "@/src/hooks/useAuth";
import { UserRole } from "@/src/lib/enums";
import { useDispatch } from "react-redux";
import { showAlert } from "@/src/lib/slices/alertDialogSlice";
import { getApiErrorMessage, isConflict } from "@/src/lib/apiError";
import { toast } from "react-hot-toast";
import { useIsMobile } from "@/src/hooks/useIsMobile";
import PropertyCard from "../PropertyCard";
import PropertySourceBadge from "../PropertySourceBadge";
import PullToRefresh from "../../mobile/PullToRefresh";
import { isVenue, listingPriceLabel } from "../venue";

type StatusFilter = 'all' | 'verified' | 'unverified';

export default function PropertiesTable() {
    const { user } = useAuth();
    // URL-backed state: filters survive navigating into a property and back,
    // the search box is debounced (it used to fire a request per keystroke)
    // and every change but the page resets to page 1.
    const table = useTableState({
        filterKeys: ["status"],
        defaultSort: "recent",
    });
    const { page, setPage, search: searchTerm, debouncedSearch, sort, setSort } = table;
    const statusFilter = (table.filters.status || 'all') as StatusFilter;
    const isVerifiedParam = statusFilter === 'all' ? null : statusFilter === 'verified';
    const { data: properties, isLoading, refetch: refetchProperties } = GetAllProperties(
        page, 10, debouncedSearch, effectiveRole(user) || UserRole.GUEST, actingOwnerId(user),
        isVerifiedParam, false, sort || 'recent',
    );
    const [propertyList, setPropertyList] = useState<IProperty[]>([]);
    const router = useRouter();

    const [selectedRow, setSelectedRow] = useState<number | null>(null);
    const [modalPosition, setModalPosition] = useState<{ top: number; left: number } | null>(null);
    const modalRef = useRef(null);
    const dispatch = useDispatch();
    const { mutate: deleteProperty } = DeleteProperty();
    const isMobile = useIsMobile();

    /**
     * Delete a property, handling the API's refusal to remove one that still
     * has live bookings.
     *
     * That refusal is a 409 naming the bookings in the way. Both delete
     * entry points on this screen used to answer it with a flat "Failed to
     * delete property" — the one piece of information the admin needed was
     * in the response and got dropped, and the `force` override the handler
     * already supports was unreachable from the UI. This mirrors the unit
     * delete flow in EditPropertyView so the two behave the same way.
     *
     * Declared above the menu that uses it: referencing it from a later
     * closure would work, but keeping definition before use avoids the
     * temporal-dead-zone trap entirely.
     */
    const handleDeleteProperty = (property: IProperty) => {
        const runDelete = (force?: boolean) =>
            deleteProperty(
                { propertyId: property.id, force },
                {
                    onSuccess: () => toast.success(MESSAGES.MSG_PROPERTY_DELETED_SUCCESSFULLY),
                    onError: (error: unknown) => {
                        const detail = getApiErrorMessage(error, MESSAGES.MSG_FAILED_TO_DELETE_PROPERTY);
                        if (!force && isConflict(error)) {
                            dispatch(
                                showAlert({
                                    title: "This property still has bookings",
                                    description:
                                        `${detail}\n\n` +
                                        `Deleting anyway removes the property but does NOT ` +
                                        `cancel or refund those bookings. The guests keep them, ` +
                                        `and you will need to resolve each one separately.`,
                                    confirmText: "Delete anyway",
                                    cancelText: "Cancel",
                                    onConfirm: () => runDelete(true),
                                }),
                            );
                            return;
                        }
                        toast.error(detail, { duration: 8000, style: { maxWidth: "520px" } });
                    },
                },
            );

        dispatch(
            showAlert({
                title: "Delete Property?",
                description: `Are you sure you want to delete ${property?.name || 'this property'}? This action cannot be undone.`,
                confirmText: "Delete",
                cancelText: "Cancel",
                onConfirm: () => runDelete(),
            })
        );
    };

    const detailButtons = [
        {
            label: "View",
            Icon: <LuEye />,
            onClick: () => {
                router.push(
                    PAGE_ROUTES.dashboard.propertyManagement.allProperties.details(propertyList[selectedRow!].id)
                )
                setSelectedRow(null)
            },
        },
        {
            label: "Edit",
            Icon: <HiOutlinePencilAlt />,
            onClick: () => {
                router.push(
                    `${PAGE_ROUTES.dashboard.propertyManagement.allProperties.details(propertyList[selectedRow!].id)}?edit=true`
                )
                setSelectedRow(null)
            },
        },
        {
            label: "Delete",
            Icon: <LuTrash2 className="text-red-500" />,
            onClick: () => {
                handleDeleteProperty(propertyList[selectedRow!]);
                setSelectedRow(null);
            },
        }
    ]

    // Handle click outside modal
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (modalRef.current && !(modalRef.current as HTMLElement).contains(event.target as Node)) {
                setSelectedRow(null);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleDotsClick = (event: React.MouseEvent, index: number) => {
        event.stopPropagation();
        setSelectedRow(index);

        const rect = (event.target as HTMLElement).getBoundingClientRect();
        setModalPosition({ top: rect.bottom + window.scrollY, left: rect.left + window.scrollX });
    };

    useEffect(() => {
        setPropertyList(properties?.data?.data?.data?.data ?? []);
    }, [properties])

    // The page reset that used to live here is now central to useTableState,
    // so it cannot be forgotten when a new filter is added.

    return (
        <div className="p-3 sm:p-6">
            <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
                <div className="p-4 sm:p-6 border-b border-gray-200">
                    <div className="flex justify-between items-center gap-3 sm:gap-4 flex-wrap mb-4">
                        <div>
                            <h1 className="text-lg sm:text-xl font-semibold text-gray-900">Property Listings</h1>
                            <p className="text-xs sm:text-sm text-gray-500 mt-1">Manage all properties and their verification status</p>
                        </div>
                        {deskCan(user, RECEPTIONIST_PERMISSIONS.addProperties) && (
                        <Link
                            href={`${PAGE_ROUTES.dashboard.propertyManagement.allProperties.create}`}
                            className="px-4 py-2 bg-primary hover:bg-primary/90 text-white text-sm font-medium rounded-lg flex items-center gap-2"
                        >
                            <FiPlus className="w-4 h-4" />
                            <span>New Property</span>
                        </Link>
                        )}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div className="flex-1 max-w-md relative">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => table.setSearch(e.target.value)}
                                className="w-full px-3 py-2 pl-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                placeholder="Search by name, city, state or address…"
                            />
                            <SearchIcon className="absolute top-[50%] -translate-y-1/2 left-3 w-5" color="#9CA3AF" />
                        </div>
                        <div className="relative">
                            <select
                                value={statusFilter}
                                onChange={(e) => table.setFilter("status", e.target.value === 'all' ? '' : e.target.value)}
                                className="w-full sm:w-auto px-4 py-2 pr-8 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm text-gray-700 appearance-none cursor-pointer bg-white"
                            >
                                <option value="all">All Status</option>
                                <option value="verified">Verified</option>
                                <option value="unverified">Unverified</option>
                            </select>
                            <FilterIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" color="#6B7280" />
                        </div>

                        {/* Sort — server-side, so it orders the whole
                            portfolio rather than the ten rows on this page. */}
                        <div className="relative">
                            <select
                                value={sort}
                                onChange={(e) => setSort(e.target.value)}
                                className="w-full sm:w-auto px-4 py-2 pr-8 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm text-gray-700 appearance-none cursor-pointer bg-white"
                                aria-label="Sort properties"
                            >
                                <option value="recent">Newest listed</option>
                                <option value="recently_verified">Recently verified</option>
                                <option value="price_asc">Price: low to high</option>
                                <option value="price_desc">Price: high to low</option>
                            </select>
                            <FilterIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" color="#6B7280" />
                        </div>

                        {table.hasActiveFilters && (
                            <button
                                onClick={table.clearFilters}
                                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors whitespace-nowrap"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>

                {isLoading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader />
                    </div>
                ) : propertyList && propertyList.length > 0 ? (
                    isMobile ? (
                        <PullToRefresh onRefresh={() => { refetchProperties(); }}>
                        <div className="space-y-3 p-4">
                            {propertyList.map((property, index) => (
                                <PropertyCard
                                    key={index}
                                    property={property}
                                    onDelete={handleDeleteProperty}
                                />
                            ))}
                        </div>
                        </PullToRefresh>
                    ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr className="text-xs font-medium text-gray-700 uppercase tracking-wider">
                                    <th className="px-6 py-3 text-left">Property Name</th>
                                    <th className="px-6 py-3 text-left">Type</th>
                                    <th className="px-6 py-3 text-left">Owner</th>
                                    <th className="px-6 py-3 text-center">Units</th>
                                    <th className="px-6 py-3 text-center">Whole Property</th>
                                    <th className="px-6 py-3 text-left">Pricing</th>
                                    <th className="px-6 py-3 text-center">Status</th>
                                    <th className="px-6 py-3 text-left">Agent</th>
                                    <th className="px-6 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {propertyList.map((property, index) => (
                                    <tr
                                        key={index}
                                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                                        onClick={() => router.push(PAGE_ROUTES.dashboard.propertyManagement.allProperties.details(property?.id))}
                                    >
                                        <td className="px-6 py-4 text-sm font-medium text-gray-900 max-w-xs">
                                            <div className="truncate">{property?.name ?? '--/--'}</div>
                                            {property?.source && (
                                                <div className="mt-1">
                                                    <PropertySourceBadge source={property.source} />
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-700">
                                            {property?.property_type ?? '--/--'}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-700">
                                            {property?.owner?.email || `${property?.owner?.profile?.firstName ?? ''} ${property?.owner?.profile?.lastName ?? ''}` || '--/--'}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-center text-gray-900 font-medium">
                                            {property?.units?.length || 0}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {property?.units?.some((u: any) => u.is_whole_property || u.isWholeProperty) ? (
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                    Yes
                                                </span>
                                            ) : (
                                                <span className="text-sm text-gray-500">No</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-900">
                                            {property?.units && property.units.length > 0 && isVenue(property?.property_type ?? property?.propertyType)
                                                ? listingPriceLabel(property.units, true)
                                                : property?.units && property.units.length > 0 ? (() => {
                                                const prices = property.units.map((u: any) => parseFloat(String(u.price_per_night || u.pricePerNight || 0)));
                                                const minPrice = Math.min(...prices);
                                                const maxPrice = Math.max(...prices);
                                                return minPrice === maxPrice
                                                    ? `₦${minPrice.toLocaleString()}/night`
                                                    : `₦${minPrice.toLocaleString()} - ₦${maxPrice.toLocaleString()}/night`;
                                            })() : '--/--'}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${property?.is_verified
                                                    ? 'bg-green-100 text-green-800'
                                                    : 'bg-red-100 text-red-800'
                                                }`}>
                                                {property?.is_verified ? 'Verified' : 'Unverified'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-700">
                                            {property?.agent?.email || property?.assigned_agent || '--/--'}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex justify-end items-center" onClick={(event) => handleDotsClick(event, index)}>
                                                <DotsIcon className="w-5 cursor-pointer" color="#6B7280" />
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    )
                ) : propertyList && propertyList.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12">
                        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                            <Icon icon="hugeicons:album-not-found-01" width="32" height="32" className="text-gray-400" />
                        </div>
                        <h3 className="text-lg font-medium text-gray-900 mb-1">No properties found</h3>
                        <p className="text-sm text-gray-500">Try adjusting your search or create a new property</p>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-12">
                        <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-4">
                            <Icon icon="mynaui:danger-octagon" width="32" height="32" className="text-red-600" />
                        </div>
                        <h3 className="text-lg font-medium text-gray-900 mb-1">Error loading properties</h3>
                        <p className="text-sm text-gray-500">Please try again later</p>
                    </div>
                )}

                {!isLoading && propertyList && propertyList.length > 0 && (
                    <div className="px-6 py-4 border-t border-gray-200">
                        <TablePagination
                            total={properties?.data?.data?.data?.meta?.total ?? 0}
                            currentPage={page}
                            setPage={setPage}
                            firstPage={properties?.data?.data?.data?.meta?.firstPage ?? 1}
                            itemsPerPage={10}
                        />
                    </div>
                )}
            </div>

            {/* Context Menu */}
            {selectedRow !== null && modalPosition && (
                <div
                    ref={modalRef}
                    className="absolute bg-white shadow-lg rounded-lg z-50 border border-gray-200 overflow-hidden"
                    style={{ top: modalPosition.top, left: modalPosition.left }}
                >
                    {detailButtons.map((button, idx) => (
                        <div
                            key={idx}
                            className="flex items-center gap-2 px-4 py-2.5 hover:bg-gray-50 cursor-pointer text-sm text-gray-700"
                            onClick={button.onClick}
                        >
                            {button.Icon}
                            <span>{button.label}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};