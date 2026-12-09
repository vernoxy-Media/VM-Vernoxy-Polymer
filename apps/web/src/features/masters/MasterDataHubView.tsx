import React, { useState } from 'react';
import { Database, Scale, FolderTree, Boxes, Tags, AlertTriangle, MapPin } from 'lucide-react';
import { RawMaterialMasterView } from './RawMaterialMasterView';
import { UnitsMasterView } from './UnitsMasterView';
import { RawMaterialCategoriesView } from './RawMaterialCategoriesView';
import { GradeCategoriesView } from './GradeCategoriesView';
import { WasteReasonsView } from './WasteReasonsView';
import { StorageLocationsView } from './StorageLocationsView';
import { useAuth } from '../../context/AuthContext';

export type MasterSubTab =
  | 'units'
  | 'rm-categories'
  | 'raw-materials'
  | 'grade-categories'
  | 'waste-reasons'
  | 'locations';

interface MasterDataHubViewProps {
  initialSubTab?: MasterSubTab;
}

export const MasterDataHubView: React.FC<MasterDataHubViewProps> = ({
  initialSubTab = 'units'
}) => {
  const { currentUser } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<MasterSubTab>(initialSubTab);

  const isAdmin = currentUser.role === 'Admin';

  // Supporting Dropdown Masters:
  // Units (UoM) -> RM Categories -> Grade Categories -> Storage Locations -> Waste Reasons
  const masterTabs: { id: MasterSubTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    {
      id: 'units',
      label: 'Unit of Measurement',
      icon: <Scale className="w-4 h-4" />,
      visible: isAdmin
    },
    {
      id: 'rm-categories',
      label: 'Raw Material Category',
      icon: <FolderTree className="w-4 h-4" />,
      visible: isAdmin
    },
    {
      id: 'raw-materials',
      label: 'Raw Material',
      icon: <Boxes className="w-4 h-4" />,
      visible: isAdmin
    },
    {
      id: 'grade-categories',
      label: 'Grade Category',
      icon: <Tags className="w-4 h-4" />,
      visible: isAdmin
    },
    {
      id: 'locations',
      label: 'Storage Locations',
      icon: <MapPin className="w-4 h-4" />,
      visible: isAdmin
    },
    {
      id: 'waste-reasons',
      label: 'Waste Reasons',
      icon: <AlertTriangle className="w-4 h-4" />,
      visible: isAdmin
    }
  ];

  const visibleTabs = masterTabs.filter((t) => t.visible);

  return (
    <div className="space-y-4">
      {/* Page Header styled like reference image */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3.5 mb-4">
          <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Master data</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Reference data behind every dropdown. Records are deactivated, never deleted, so history stays intact.
            </p>
          </div>
        </div>

        {/* Clean Single-Row Horizontal Navigation Tabs */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {visibleTabs.map((tab) => {
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`flex items-center gap-2 px-3 h-9 text-sm font-medium rounded-lg whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="animate-in fade-in-50 duration-200">
        {activeSubTab === 'units' && <UnitsMasterView />}
        {activeSubTab === 'rm-categories' && <RawMaterialCategoriesView />}
        {activeSubTab === 'raw-materials' && <RawMaterialMasterView />}
        {activeSubTab === 'grade-categories' && <GradeCategoriesView />}
        {activeSubTab === 'locations' && <StorageLocationsView />}
        {activeSubTab === 'waste-reasons' && <WasteReasonsView />}
      </div>
    </div>
  );
};
