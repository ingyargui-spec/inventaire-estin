/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Plus, 
  Search, 
  Camera, 
  FileText, 
  Printer, 
  ChevronRight, 
  Building2, 
  Monitor, 
  History,
  Settings,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  QrCode
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast, Toaster } from 'sonner';
import { Asset, BlocType, InventorySheet } from './types';
import { QRCodeSVG } from 'qrcode.react';
import { generateInventoryPDF, generateLabelsPDF } from './lib/pdfUtils';
import { extractInventoryData } from './services/geminiService';
import { auth, db, logout, signInWithEmailAndPassword } from './firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { onAuthStateChanged } from './firebase';

const BLOCS: BlocType[] = ['Administratif', 'Pédagogique', 'Digital Hub'];
const FLOORS = ['RDC', '1er Étage', '2ème Étage'];

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [activeBloc, setActiveBloc] = useState<BlocType>('Administratif');
  const [activeFloor, setActiveFloor] = useState('RDC');
  const [activeRoom, setActiveRoom] = useState('Salle N° 06');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [inventorySheets, setInventorySheets] = useState<InventorySheet[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isAssetFormOpen, setIsAssetFormOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [newAsset, setNewAsset] = useState<Partial<Asset>>({
    designation: '',
    inventoryNumber: '',
    quantity: 1,
    status: 'Conforme',
    observation: 'Conforme à la décharge'
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Veuillez remplir tous les champs');
      return;
    }
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('Connexion réussie');
    } catch (error: any) {
      console.error(error);
      toast.error('Erreur de connexion: ' + error.message);
    } finally {
      setIsLoggingIn(false);
    }
  };
  const handleFirestoreError = (error: any, operation: OperationType, path: string) => {
    const errInfo = {
      error: error.message,
      operationType: operation,
      path,
      authInfo: {
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email,
      }
    };
    console.error('Firestore Error:', JSON.stringify(errInfo));
    toast.error(`Erreur de base de données: ${error.message}`);
  };

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Assets Listener
  useEffect(() => {
    if (!user) {
      setAssets([]);
      return;
    }

    const q = query(collection(db, 'assets'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedAssets = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Asset[];
      setAssets(loadedAssets);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'assets');
    });

    return () => unsubscribe();
  }, [user]);

  // Sheets Listener
  useEffect(() => {
    if (!user) {
      setInventorySheets([]);
      return;
    }

    const q = query(collection(db, 'inventorySheets'), orderBy('date', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedSheets = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as InventorySheet[];
      setInventorySheets(loadedSheets);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'inventorySheets');
    });

    return () => unsubscribe();
  }, [user]);

  const handleAddAsset = async () => {
    if (!newAsset.designation || !newAsset.inventoryNumber) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }

    const assetData = {
      ...newAsset,
      bloc: activeBloc,
      floor: activeFloor,
      room: activeRoom,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    try {
      await addDoc(collection(db, 'assets'), assetData);
      setIsAssetFormOpen(false);
      setNewAsset({
        designation: '',
        inventoryNumber: '',
        quantity: 1,
        status: 'Conforme',
        observation: 'Conforme à la décharge'
      });
      toast.success('Article ajouté avec succès');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'assets');
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = (reader.result as string).split(',')[1];
      try {
        const data = await extractInventoryData(base64String);
        if (data.assets) {
          const newAssetsData = data.assets.map((a: any) => ({
            ...a,
            bloc: data.location?.bloc || activeBloc,
            floor: data.location?.floor || activeFloor,
            room: data.location?.room || activeRoom,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }));

          // Add each asset to Firestore
          for (const asset of newAssetsData) {
            await addDoc(collection(db, 'assets'), asset);
          }

          // Index in Digital Hub
          const newSheet = {
            academicYear: "2025/2026",
            bloc: data.location?.bloc || activeBloc,
            floor: data.location?.floor || activeFloor,
            room: data.location?.room || activeRoom,
            assets: newAssetsData,
            date: new Date().toISOString()
          };
          await addDoc(collection(db, 'inventorySheets'), newSheet);

          toast.success(`${newAssetsData.length} articles extraits et indexés dans le Digital Hub`);
        }
      } catch (error) {
        console.error(error);
        toast.error('Erreur lors de la reconnaissance de l\'image');
      } finally {
        setIsScanning(false);
        setIsScannerOpen(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportPDF = () => {
    const doc = generateInventoryPDF(filteredAssets, { bloc: activeBloc, floor: activeFloor, room: activeRoom });
    doc.save(`Inventaire_${activeBloc}_${activeFloor}_${activeRoom}.pdf`);
    toast.success('PDF généré avec succès');
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredAssets = assets.filter(asset => 
    asset.bloc === activeBloc && 
    asset.floor === activeFloor && 
    asset.room === activeRoom &&
    (asset.designation.toLowerCase().includes(searchTerm.toLowerCase()) || 
     asset.inventoryNumber.includes(searchTerm))
  );

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-medium animate-pulse">Chargement du système...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex text-slate-900 font-sans">
      <Toaster position="top-right" />
      
      {!user ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <Card className="max-w-md w-full border-none shadow-2xl bg-white overflow-hidden">
            <div className="h-2 bg-blue-600" />
            <CardHeader className="text-center pt-10 pb-6">
              <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 mx-auto mb-6">
                <Building2 size={32} />
              </div>
              <CardTitle className="text-2xl font-bold tracking-tight">ESTIN Patrimoine</CardTitle>
              <CardDescription>Système de Gestion de Patrimoine de l'ESTIN</CardDescription>
            </CardHeader>
            <CardContent className="px-10 pb-10 space-y-6">
              <div className="space-y-4">
                <div className="flex items-start gap-3 text-sm">
                  <div className="w-5 h-5 rounded-full bg-green-50 flex items-center justify-center text-green-600 mt-0.5">
                    <CheckCircle2 size={14} />
                  </div>
                  <p className="text-slate-600">Numérisation intelligente par IA</p>
                </div>
                <div className="flex items-start gap-3 text-sm">
                  <div className="w-5 h-5 rounded-full bg-green-50 flex items-center justify-center text-green-600 mt-0.5">
                    <CheckCircle2 size={14} />
                  </div>
                  <p className="text-slate-600">Suivi en temps réel du mobilier</p>
                </div>
                <div className="flex items-start gap-3 text-sm">
                  <div className="w-5 h-5 rounded-full bg-green-50 flex items-center justify-center text-green-600 mt-0.5">
                    <CheckCircle2 size={14} />
                  </div>
                  <p className="text-slate-600">Génération automatique d'étiquettes QR</p>
                </div>
              </div>
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email professionnel</Label>
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="nom@estin.dz" 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Mot de passe</Label>
                  <Input 
                    id="password" 
                    type="password" 
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <Button 
                  type="submit" 
                  disabled={isLoggingIn}
                  className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-base font-bold shadow-lg shadow-blue-200"
                >
                  {isLoggingIn ? 'Connexion...' : 'Se connecter'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          {/* Sidebar */}
      <AnimatePresence mode="wait">
        {isSidebarOpen && (
          <motion.aside 
            initial={{ x: -300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -300, opacity: 0 }}
            className="w-72 bg-white border-r border-slate-200 flex flex-col sticky top-0 h-screen z-40"
          >
            <div className="p-6 border-bottom border-slate-100 flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white">
                <Building2 size={24} />
              </div>
              <div>
                <h1 className="font-bold text-lg tracking-tight">ESTIN</h1>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Patrimoine</p>
              </div>
            </div>

            <ScrollArea className="flex-1 px-4 py-4">
              <div className="space-y-6">
                <div>
                  <label className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 block">Navigation</label>
                  <nav className="space-y-1">
                    {BLOCS.map(bloc => (
                      <button
                        key={bloc}
                        onClick={() => setActiveBloc(bloc)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                          activeBloc === bloc 
                            ? 'bg-blue-50 text-blue-600' 
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <LayoutDashboard size={18} />
                        {bloc}
                        {activeBloc === bloc && <motion.div layoutId="active-nav" className="ml-auto w-1.5 h-1.5 bg-blue-600 rounded-full" />}
                      </button>
                    ))}
                  </nav>
                </div>

                <div>
                  <label className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 block">Outils</label>
                  <nav className="space-y-1">
                    <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 transition-all">
                      <History size={18} />
                      Historique
                    </button>
                    <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 transition-all">
                      <Settings size={18} />
                      Paramètres
                    </button>
                  </nav>
                </div>
              </div>
            </ScrollArea>

            <div className="p-4 border-t border-slate-100">
              <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50">
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs">
                  JD
                </div>
                <div className="flex-1 overflow-hidden">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold truncate">{user.displayName || 'Utilisateur'}</p>
                    {user.email === 'ing_yargui@estin.dz' && (
                      <Badge className="bg-blue-600 text-[8px] h-3 px-1 uppercase text-white border-none">Admin</Badge>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
                </div>
                <button onClick={logout} className="text-slate-400 hover:text-red-500 transition-colors">
                  <LogOut size={16} />
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
              {isSidebarOpen ? <Menu size={20} /> : <Menu size={20} />}
            </Button>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
              <span>{activeBloc}</span>
              <ChevronRight size={14} />
              <span>{activeFloor}</span>
              <ChevronRight size={14} />
              <span className="text-slate-900">{activeRoom}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <Input 
                placeholder="Rechercher un article..." 
                className="pl-10 bg-slate-50 border-none focus-visible:ring-1 focus-visible:ring-blue-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Dialog open={isScannerOpen} onOpenChange={setIsScannerOpen}>
              <DialogTrigger render={<Button className="bg-blue-600 hover:bg-blue-700 text-white gap-2 shadow-sm" />}>
                <Camera size={18} />
                Scanner
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Scanner une fiche d'inventaire</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-200 rounded-xl gap-4 bg-slate-50">
                  {isScanning ? (
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                      <p className="text-sm font-medium text-slate-600">Analyse de l'image par l'IA...</p>
                    </div>
                  ) : (
                    <>
                      <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                        <Camera size={32} />
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold">Prendre une photo ou uploader</p>
                        <p className="text-xs text-slate-500 mt-1">Gemini extraira automatiquement les données</p>
                      </div>
                      <Input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        id="scanner-upload" 
                        onChange={handleFileUpload}
                      />
                      <Button variant="outline" className="mt-2" render={<label htmlFor="scanner-upload" className="cursor-pointer" />}>
                        Choisir un fichier
                      </Button>
                    </>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        {/* Content Area */}
        <ScrollArea className="flex-1 p-8">
          <div className="max-w-6xl mx-auto space-y-8">
            {activeBloc === 'Digital Hub' ? (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight">Digital Hub</h2>
                    <p className="text-slate-500">Centralisation numérique de toutes les fiches d'inventaire</p>
                  </div>
                  <Button variant="outline" className="gap-2">
                    <History size={18} />
                    Synchroniser
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {inventorySheets.length > 0 ? (
                    inventorySheets.map(sheet => (
                      <Card key={sheet.id} className="border-none shadow-sm hover:shadow-md transition-shadow group cursor-pointer">
                        <CardHeader className="pb-2">
                          <div className="flex justify-between items-start">
                            <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 mb-2">
                              <FileText size={20} />
                            </div>
                            <Badge variant="outline" className="text-[10px] uppercase tracking-wider">{sheet.academicYear}</Badge>
                          </div>
                          <CardTitle className="text-base">{sheet.room}</CardTitle>
                          <CardDescription>{sheet.bloc} • {sheet.floor}</CardDescription>
                        </CardHeader>
                        <CardContent>
                          <div className="flex items-center justify-between text-xs text-slate-500 mb-4">
                            <span>{sheet.assets.length} articles</span>
                            <span>{new Date(sheet.date).toLocaleDateString()}</span>
                          </div>
                          <div className="flex gap-2">
                            <Button variant="secondary" size="sm" className="flex-1 text-xs" onClick={() => generateInventoryPDF(sheet.assets, sheet).save(`Fiche_${sheet.room}.pdf`)}>
                              <Printer size={14} className="mr-1" />
                              PDF
                            </Button>
                            <Button variant="ghost" size="sm" className="flex-1 text-xs group-hover:bg-blue-50 group-hover:text-blue-600">
                              Voir détails
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <div className="col-span-full py-20 flex flex-col items-center justify-center text-slate-400 gap-4 bg-white rounded-2xl border border-dashed border-slate-200">
                      <Monitor size={48} strokeWidth={1} />
                      <div className="text-center">
                        <p className="font-medium">Le Digital Hub est vide</p>
                        <p className="text-xs">Scannez une fiche d'inventaire pour commencer l'indexation</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Stats / Quick Info */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
                  <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Total Articles</p>
                      <div className="flex items-end gap-2">
                        <h3 className="text-3xl font-bold">{filteredAssets.length}</h3>
                        <Badge variant="secondary" className="mb-1 bg-blue-50 text-blue-600 border-none">Actifs</Badge>
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Conformité</p>
                      <div className="flex items-end gap-2">
                        <h3 className="text-3xl font-bold text-green-600">
                          {filteredAssets.filter(a => a.status === 'Conforme').length}
                        </h3>
                        <p className="text-xs text-slate-500 mb-1">Articles conformes</p>
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Anomalies</p>
                      <div className="flex items-end gap-2">
                        <h3 className="text-3xl font-bold text-red-600">
                          {filteredAssets.filter(a => a.status === 'Non-conforme').length}
                        </h3>
                        <p className="text-xs text-slate-500 mb-1">À vérifier</p>
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-white">
                    <CardContent className="p-6">
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Digital Hub</p>
                      <div className="flex items-end gap-2">
                        <h3 className="text-3xl font-bold text-blue-600">{inventorySheets.length}</h3>
                        <p className="text-xs text-slate-500 mb-1">Fiches indexées</p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
            <Tabs defaultValue="RDC" className="w-full" onValueChange={setActiveFloor}>
              <div className="flex items-center justify-between mb-6">
                <TabsList className="bg-white border border-slate-200 p-1 rounded-xl">
                  {FLOORS.map(floor => (
                    <TabsTrigger 
                      key={floor} 
                      value={floor}
                      className="rounded-lg px-6 data-[state=active]:bg-blue-600 data-[state=active]:text-white"
                    >
                      {floor}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="rounded-lg gap-2" onClick={() => {
                    generateLabelsPDF(filteredAssets).save(`Etiquettes_${activeRoom}.pdf`);
                    toast.success('Étiquettes générées');
                  }}>
                    <QrCode size={16} />
                    Étiquettes
                  </Button>
                  <Button variant="outline" size="sm" className="rounded-lg gap-2" onClick={handlePrint}>
                    <Printer size={16} />
                    Imprimer Fiche
                  </Button>
                  <Dialog open={isAssetFormOpen} onOpenChange={setIsAssetFormOpen}>
                    <DialogTrigger render={<Button size="sm" className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg gap-2" />}>
                      <Plus size={16} />
                      Nouvel Article
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Ajouter un nouvel article</DialogTitle>
                      </DialogHeader>
                      <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                          <Label htmlFor="designation">Désignation</Label>
                          <Input 
                            id="designation" 
                            placeholder="Ex: Bureau pour agent" 
                            value={newAsset.designation}
                            onChange={(e) => setNewAsset(prev => ({ ...prev, designation: e.target.value }))}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="inventory">N° d'inventaire</Label>
                          <Input 
                            id="inventory" 
                            placeholder="XXXXXX/EUB/M05/2014" 
                            value={newAsset.inventoryNumber}
                            onChange={(e) => setNewAsset(prev => ({ ...prev, inventoryNumber: e.target.value }))}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="grid gap-2">
                            <Label htmlFor="quantity">Quantité</Label>
                            <Input 
                              id="quantity" 
                              type="number" 
                              value={newAsset.quantity}
                              onChange={(e) => setNewAsset(prev => ({ ...prev, quantity: parseInt(e.target.value) }))}
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor="status">État</Label>
                            <Select 
                              value={newAsset.status} 
                              onValueChange={(v: any) => setNewAsset(prev => ({ ...prev, status: v }))}
                            >
                              <SelectTrigger id="status">
                                <SelectValue placeholder="Choisir l'état" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Conforme">Conforme</SelectItem>
                                <SelectItem value="Non-conforme">Non-conforme</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="observation">Observation</Label>
                          <Input 
                            id="observation" 
                            placeholder="Observations éventuelles" 
                            value={newAsset.observation}
                            onChange={(e) => setNewAsset(prev => ({ ...prev, observation: e.target.value }))}
                          />
                        </div>
                      </div>
                      <Button onClick={handleAddAsset} className="w-full bg-blue-600 hover:bg-blue-700">Enregistrer</Button>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>

              <TabsContent value={activeFloor} className="mt-0 print:block">
                <Card className="border-none shadow-sm bg-white overflow-hidden print:shadow-none print:border print:border-slate-200">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-8 print:bg-white">
                    <div className="flex flex-col items-center text-center mb-6 space-y-1">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">République Algérienne Démocratique et Populaire</p>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Ministère de l'Enseignement Supérieur et de la Recherche Scientifique</p>
                      <div className="py-4">
                        <h1 className="text-3xl font-black tracking-tighter text-blue-600">ESTIN</h1>
                        <p className="text-[8px] font-bold text-slate-400 uppercase max-w-[200px] mx-auto leading-tight">Ecole Supérieure en Sciences et Technologies de l'Informatique et du Numérique</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                      <div>
                        <CardTitle className="text-xl font-bold">Fiche d'inventaire</CardTitle>
                        <CardDescription className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-[10px] font-bold">2025/2026</Badge>
                          <span>{activeBloc} • {activeFloor} • {activeRoom}</span>
                        </CardDescription>
                      </div>
                      <Select value={activeRoom} onValueChange={setActiveRoom}>
                        <SelectTrigger className="w-48 bg-white print:hidden">
                          <SelectValue placeholder="Choisir une salle" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Salle N° 06">Salle N° 06</SelectItem>
                          <SelectItem value="Salle N° 07">Salle N° 07</SelectItem>
                          <SelectItem value="Bureau 102">Bureau 102</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </CardHeader>
                  <Table className="print:border-collapse print:w-full">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent border-slate-100 print:border-slate-300">
                        <TableHead className="w-12 text-center font-bold text-slate-400 print:text-black print:border print:border-slate-300">N°</TableHead>
                        <TableHead className="font-bold text-slate-900 print:text-black print:border print:border-slate-300">Désignation</TableHead>
                        <TableHead className="font-bold text-slate-900 print:text-black print:border print:border-slate-300">N° d'inventaire</TableHead>
                        <TableHead className="text-center font-bold text-slate-900 print:text-black print:border print:border-slate-300">Quantité</TableHead>
                        <TableHead className="font-bold text-slate-900 print:text-black print:border print:border-slate-300">État</TableHead>
                        <TableHead className="font-bold text-slate-900 print:text-black print:border print:border-slate-300">Observation</TableHead>
                        <TableHead className="w-12 print:hidden"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssets.length > 0 ? (
                        filteredAssets.map((asset, index) => (
                          <TableRow key={asset.id} className="border-slate-50 hover:bg-slate-50/50 transition-colors group print:border-slate-300">
                            <TableCell className="text-center font-mono text-xs text-slate-400 print:text-black print:border print:border-slate-300">
                              {(index + 1).toString().padStart(2, '0')}
                            </TableCell>
                            <TableCell className="font-medium print:text-black print:border print:border-slate-300">{asset.designation}</TableCell>
                            <TableCell className="print:border print:border-slate-300">
                              <code className="bg-slate-100 px-2 py-1 rounded text-xs font-mono text-slate-600 print:bg-transparent print:p-0">
                                {asset.inventoryNumber}
                              </code>
                            </TableCell>
                            <TableCell className="text-center font-bold print:text-black print:border print:border-slate-300">
                              {asset.quantity.toString().padStart(2, '0')}
                            </TableCell>
                            <TableCell className="print:border print:border-slate-300">
                              {asset.status === 'Conforme' ? (
                                <Badge className="bg-green-50 text-green-600 border-none hover:bg-green-100 gap-1.5 py-1 print:bg-white print:text-black print:border print:border-slate-200">
                                  <CheckCircle2 size={12} />
                                  Conforme
                                </Badge>
                              ) : (
                                <Badge className="bg-red-50 text-red-600 border-none hover:bg-red-100 gap-1.5 py-1 print:bg-white print:text-black print:border print:border-slate-200">
                                  <AlertCircle size={12} />
                                  Non-conforme
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-sm text-slate-500 italic print:text-black print:border print:border-slate-300">
                              {asset.observation}
                            </TableCell>
                            <TableCell className="print:hidden">
                              <Dialog>
                                <DialogTrigger render={<Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 transition-opacity" />}>
                                  <QrCode size={16} className="text-slate-400 hover:text-blue-600" />
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-xs">
                                  <DialogHeader>
                                    <DialogTitle>Étiquette d'inventaire</DialogTitle>
                                  </DialogHeader>
                                  <div className="flex flex-col items-center gap-6 py-4">
                                    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                                      <div className="flex flex-col items-center gap-2 mb-4">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">ESTIN PATRIMOINE</p>
                                        <div className="w-32 h-32 bg-white flex items-center justify-center">
                                          <QRCodeSVG 
                                            value={asset.inventoryNumber} 
                                            size={128}
                                            level="H"
                                            includeMargin={false}
                                          />
                                        </div>
                                      </div>
                                      <div className="text-center space-y-1">
                                        <p className="text-sm font-bold truncate max-w-[200px]">{asset.designation}</p>
                                        <p className="text-xs font-mono text-blue-600 font-bold">{asset.inventoryNumber}</p>
                                      </div>
                                    </div>
                                    <Button className="w-full gap-2">
                                      <Printer size={16} />
                                      Imprimer l'étiquette
                                    </Button>
                                  </div>
                                </DialogContent>
                              </Dialog>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} className="h-48 text-center">
                            <div className="flex flex-col items-center justify-center text-slate-400 gap-2">
                              <FileText size={48} strokeWidth={1} />
                              <p className="text-sm font-medium">Aucun article trouvé pour cette salle</p>
                              <Button variant="link" className="text-blue-600">Scanner une fiche d'inventaire</Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>
    </ScrollArea>
  </main>
</>
)}
</div>
);
}
