import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  signInWithCustomToken
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot,
  query,
  orderBy,
  serverTimestamp 
} from 'firebase/firestore';
import { 
  ShoppingCart, 
  Plus, 
  Trash2, 
  Check, 
  Store, 
  Euro, 
  Search, 
  Share2, 
  RefreshCw,
  Tag,
  AlertTriangle
} from 'lucide-react';

// --- Firebase Configuration ---
// ACHTUNG: Hier müssen deine EIGENEN Daten stehen, die du von Firebase kopiert hast.
// Wenn du dies lokal ausführst, ersetze den untenstehenden Block durch deinen eigenen Config-Block.
const firebaseConfig = {
  apiKey: "AIzaSyDzrK_UpT3yrCCFV7-fTa91jLNcr4yW3iE",
  authDomain: "marktfuchs-74372.firebaseapp.com",
  projectId: "marktfuchs-74372",
  storageBucket: "marktfuchs-74372.firebasestorage.app",
  messagingSenderId: "718082211180",
  appId: "1:718082211180:web:72e02ccdbfb90b0eb78749",
  measurementId: "G-7LWV6JPP5C"
};

// Fallback für den Fall, dass die Config fehlerhaft ist
let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Firebase Init Error:", e);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Mock Database for Austrian Deals ---
const MOCK_DEALS = {
  'milch': { price: 1.15, store: 'Hofer', isOffer: false },
  'laktosefreie milch': { price: 1.49, store: 'Spar', isOffer: false },
  'butter': { price: 1.89, store: 'Lidl', isOffer: true }, 
  'brot': { price: 2.29, store: 'Bäcker', isOffer: false },
  'bier': { price: 0.99, store: 'Billa', isOffer: true }, 
  'gösser': { price: 1.09, store: 'Billa Plus', isOffer: true },
  'cola': { price: 1.35, store: 'Penny', isOffer: true },
  'kaffee': { price: 4.99, store: 'Spar', isOffer: true },
  'nudeln': { price: 0.79, store: 'Hofer', isOffer: false },
  'tomaten': { price: 2.49, store: 'Billa', isOffer: false },
  'bananen': { price: 1.69, store: 'Lidl', isOffer: true },
  'schokolade': { price: 1.99, store: 'Spar', isOffer: false },
  'waschmittel': { price: 12.99, store: 'Bipa', isOffer: true },
};

const STORES = ['Spar', 'Billa', 'Billa Plus', 'Hofer', 'Lidl', 'Penny', 'Bipa', 'dm', 'Sonstiges'];

const App = () => {
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  
  // State for inputs
  const [listId, setListId] = useState('UnserEinkauf'); 
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemStore, setNewItemStore] = useState('');
  const [dealMessage, setDealMessage] = useState(null);

  // --- Auth & Data Sync ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (!auth) throw new Error("Firebase wurde nicht korrekt initialisiert. Prüfe deine Config.");
        
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          // Versuche anonyme Anmeldung
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth Error:", error);
        // Benutzerfreundliche Fehlermeldung
        if (error.code === 'auth/admin-restricted-operation' || error.message.includes('admin-restricted')) {
          setAuthError("Anonyme Anmeldung ist deaktiviert. Bitte aktiviere 'Anonymous' unter Authentication in der Firebase Console.");
        } else {
          setAuthError(error.message || "Fehler bei der Anmeldung.");
        }
        setLoading(false);
      }
    };
    
    initAuth();
    
    if (auth) {
      const unsubscribe = onAuthStateChanged(auth, (u) => {
        setUser(u);
        if (!u && !authError) {
            // Wenn wir keinen User haben, aber auch keinen expliziten Fehler, warten wir noch kurz oder zeigen nichts an.
        }
      });
      return () => unsubscribe();
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    if (!db) return;

    setLoading(true);
    setAuthError(null);

    const q = collection(db, 'artifacts', appId, 'public', 'data', 'shared_items');
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allItems = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      const myItems = allItems.filter(item => item.listId === listId);
      
      myItems.sort((a, b) => {
        if (a.checked === b.checked) {
          return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
        }
        return a.checked ? 1 : -1;
      });

      setItems(myItems);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching items:", error);
      if (error.code === 'permission-denied') {
          setAuthError("Zugriff verweigert. Prüfe deine Firestore Regeln oder Datenbank-Erstellung (Testmodus).");
      } else {
          setAuthError("Fehler beim Laden der Daten: " + error.message);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, listId]);

  // --- Logic ---

  const checkForDeal = (name) => {
    const lowerName = name.toLowerCase().trim();
    const foundKey = Object.keys(MOCK_DEALS).find(key => lowerName.includes(key));
    
    if (foundKey) {
      const deal = MOCK_DEALS[foundKey];
      setNewItemPrice(deal.price.toString());
      setNewItemStore(deal.store);
      setDealMessage({
        text: `Aktion gefunden bei ${deal.store}!`,
        isOffer: deal.isOffer
      });
      return deal;
    } else {
      setDealMessage(null);
      return null;
    }
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!newItemName.trim() || !user) return;

    const finalStore = newItemStore || 'Sonstiges';
    const finalPrice = parseFloat(newItemPrice) || 0;
    const dealInfo = checkForDeal(newItemName);
    const isOffer = dealInfo ? dealInfo.isOffer : false;

    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'shared_items'), {
        listId: listId,
        name: newItemName,
        price: finalPrice,
        store: finalStore,
        checked: false,
        isOffer: isOffer,
        createdAt: serverTimestamp(),
        createdBy: user.uid
      });

      setNewItemName('');
      setNewItemPrice('');
      setNewItemStore('');
      setDealMessage(null);
    } catch (err) {
      console.error("Error adding item:", err);
      alert("Fehler beim Hinzufügen. Bist du verbunden?");
    }
  };

  const toggleCheck = async (item) => {
    try {
      const itemRef = doc(db, 'artifacts', appId, 'public', 'data', 'shared_items', item.id);
      await updateDoc(itemRef, { checked: !item.checked });
    } catch (err) {
      console.error("Error toggling:", err);
    }
  };

  const deleteItem = async (id) => {
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'shared_items', id));
    } catch (err) {
      console.error("Error deleting:", err);
    }
  };

  const groupedItems = useMemo(() => {
    const groups = {};
    items.forEach(item => {
      const store = item.store || 'Sonstiges';
      if (!groups[store]) groups[store] = [];
      groups[store].push(item);
    });
    return groups;
  }, [items]);

  const totalCost = items.reduce((sum, item) => sum + (item.checked ? 0 : (item.price || 0)), 0);
  const totalCostAll = items.reduce((sum, item) => sum + (item.price || 0), 0); 
  const totalItemsCount = items.filter(i => !i.checked).length;

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(val);
  };

  // --- ERROR STATE ---
  if (authError) return (
    <div className="flex flex-col items-center justify-center h-screen bg-red-50 text-red-800 p-6 text-center">
      <AlertTriangle className="w-16 h-16 mb-4 text-red-500" />
      <h2 className="text-xl font-bold mb-2">Verbindungsproblem</h2>
      <p className="mb-4">{authError}</p>
      <div className="text-sm bg-white p-4 rounded shadow text-left max-w-md border border-red-200">
        <strong>Tipp zur Behebung:</strong>
        <ol className="list-decimal ml-5 mt-2 space-y-1">
          <li>Gehe zur <a href="https://console.firebase.google.com" target="_blank" className="underline text-blue-600">Firebase Console</a>.</li>
          <li>Wähle dein Projekt aus.</li>
          <li>Gehe zu <strong>Build &gt; Authentication</strong>.</li>
          <li>Klicke auf den Tab <strong>Sign-in method</strong>.</li>
          <li>Aktiviere <strong>Anonymous</strong>.</li>
        </ol>
      </div>
      <button onClick={() => window.location.reload()} className="mt-6 bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700">
        Seite neu laden
      </button>
    </div>
  );

  if (loading) return (
    <div className="flex items-center justify-center h-screen bg-slate-50 text-slate-500">
      <RefreshCw className="animate-spin mr-2" /> Lade Einkaufsliste...
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 font-sans pb-24 text-slate-800">
      {/* Header */}
      <header className="bg-blue-600 text-white p-4 shadow-lg sticky top-0 z-10">
        <div className="max-w-xl mx-auto">
          <div className="flex justify-between items-center mb-4">
            <h1 className="text-xl font-bold flex items-center">
              <ShoppingCart className="mr-2" /> MarktFuchs
            </h1>
            <div className="bg-blue-700 px-3 py-1 rounded-full text-xs font-medium flex items-center">
              <Share2 className="w-3 h-3 mr-1" /> Sync an
            </div>
          </div>
          
          <div className="bg-blue-700/50 p-2 rounded-lg flex items-center space-x-2">
            <label className="text-xs text-blue-200 whitespace-nowrap">Listen-Code:</label>
            <input 
              type="text" 
              value={listId}
              onChange={(e) => setListId(e.target.value)}
              className="bg-transparent border-b border-blue-300 text-white w-full focus:outline-none placeholder-blue-300/50"
              placeholder="z.B. FamilieHuber"
            />
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-6">
        
        {/* Add Item Form */}
        <div className="bg-white rounded-xl shadow-sm p-4 border border-slate-200">
          <form onSubmit={handleAddItem} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Neues Produkt</label>
              <div className="relative">
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => {
                    setNewItemName(e.target.value);
                    checkForDeal(e.target.value);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 pl-10 focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all"
                  placeholder="z.B. Milch, Bier, Brot..."
                />
                <Search className="w-5 h-5 text-slate-400 absolute left-3 top-3.5" />
              </div>
              
              {dealMessage && (
                <div className={`text-xs mt-2 flex items-center ${dealMessage.isOffer ? 'text-amber-600 font-bold' : 'text-blue-600'}`}>
                  {dealMessage.isOffer ? <Tag className="w-3 h-3 mr-1" /> : <Check className="w-3 h-3 mr-1" />}
                  {dealMessage.text}
                </div>
              )}
            </div>

            <div className="flex space-x-2">
              <div className="w-1/2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Preis (€)</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.01"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 pl-8 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    placeholder="0.00"
                  />
                  <Euro className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              <div className="w-1/2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Geschäft</label>
                <div className="relative">
                  <select
                    value={newItemStore}
                    onChange={(e) => setNewItemStore(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 pl-8 appearance-none focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="">Wählen...</option>
                    {STORES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <Store className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>

            <button 
              type="submit" 
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg flex items-center justify-center transition-colors shadow-md active:scale-95"
            >
              <Plus className="w-5 h-5 mr-1" /> Hinzufügen
            </button>
          </form>
        </div>

        {/* Shopping Lists by Store */}
        <div className="space-y-6">
          {Object.keys(groupedItems).length === 0 && (
            <div className="text-center py-12 text-slate-400">
              <ShoppingCart className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Deine Liste ist leer.</p>
              <p className="text-sm">Füge Produkte hinzu um zu starten.</p>
            </div>
          )}

          {Object.keys(groupedItems).map(store => (
            <div key={store} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2 border-b border-slate-100 flex justify-between items-center">
                <h2 className="font-bold text-slate-700 flex items-center">
                  <Store className="w-4 h-4 mr-2 text-slate-400" />
                  {store}
                </h2>
                <span className="text-xs font-mono text-slate-500 bg-slate-200 px-2 py-0.5 rounded">
                  {formatCurrency(groupedItems[store].reduce((sum, i) => sum + (i.checked ? 0 : i.price), 0))}
                </span>
              </div>
              
              <div className="divide-y divide-slate-100">
                {groupedItems[store].map(item => (
                  <div 
                    key={item.id} 
                    className={`flex items-center justify-between p-4 transition-all ${item.checked ? 'bg-slate-50 opacity-60' : 'bg-white'}`}
                  >
                    <div className="flex items-center flex-1">
                      <button
                        onClick={() => toggleCheck(item)}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center mr-3 transition-colors ${
                          item.checked 
                            ? 'bg-blue-500 border-blue-500 text-white' 
                            : 'border-slate-300 text-transparent hover:border-blue-400'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      
                      <div className="flex-1">
                        <p className={`font-medium ${item.checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          {item.name}
                        </p>
                        {item.isOffer && !item.checked && (
                          <span className="text-[10px] uppercase font-bold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded inline-block mt-1">
                            Aktion
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-3">
                      {item.price > 0 && (
                        <span className={`font-mono text-sm ${item.checked ? 'text-slate-400' : 'text-slate-600'}`}>
                          {formatCurrency(item.price)}
                        </span>
                      )}
                      <button 
                        onClick={() => deleteItem(item.id)}
                        className="text-slate-300 hover:text-red-500 transition-colors p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Footer / Total */}
      {items.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4 shadow-lg z-20">
          <div className="max-w-xl mx-auto flex justify-between items-center">
            
            <div className="flex flex-col space-y-1">
              <div className="flex items-center space-x-4">
                <span className="text-xs text-slate-400 uppercase tracking-wider w-12">Offen:</span>
                <span className="text-xl font-bold text-blue-700">{formatCurrency(totalCost)}</span>
                <span className="text-xs text-slate-400">({totalItemsCount} Artikel)</span>
              </div>
              <div className="flex items-center space-x-4">
                 <span className="text-xs text-slate-400 uppercase tracking-wider w-12">Gesamt:</span>
                 <span className="text-sm font-semibold text-slate-500">{formatCurrency(totalCostAll)}</span>
              </div>
            </div>

            <div className="text-[10px] text-slate-300 max-w-[120px] text-right leading-tight">
              Preise basieren auf Demo-Daten.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;