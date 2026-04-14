export interface Asset {
  id: string;
  designation: string;
  inventoryNumber: string; // Format: XXXXXX/EUB/M05/2014
  quantity: number;
  status: 'Conforme' | 'Non-conforme';
  observation: string;
  bloc: string;
  floor: string;
  room: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventorySheet {
  id: string;
  academicYear: string;
  bloc: string;
  floor: string;
  room: string;
  assets: Asset[];
  date: string;
}

export type BlocType = 'Administratif' | 'Pédagogique' | 'Digital Hub';
