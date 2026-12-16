"use client";

import React, { useState, useEffect } from "react";
import {
  MapPin,
  Calendar,
  Clock,
  Plus,
  MoreVertical,
  TrendingUp,
  Users,
  X,
  Loader2,
  Trash2,
  Image as ImageIcon,
  CheckCircle,
  Package,
  ArrowRight,
  ArrowLeft,
  Settings2,
  Edit2,
  Eye,
  EyeOff,
  Star,
  Tag,
  Percent,
  Bell,
  Wrench,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";
import { supabase, getTableName } from "@/lib/supabase";
import VenderModal from "@/components/portal/VenderModal";
import {
  fetchMyPointsAction,
  fetchManageProductsAction,
  deletePosAction,
  saveIdentityAction,
  savePromoAction,
  quickAddProductAction,
  createPosWizardAction,
  fetchPosMetricsAction,
} from "@/actions/pos_management";
import { fetchProductSuggestionsAction } from "@/actions/pos";
import { uploadImageAction } from "@/actions/upload";
import {
  deleteProductAction,
  toggleProductActiveAction,
} from "@/actions/products";
import { fetchPublicCredentialAction } from "@/actions/logistics_zone";
import GoogleAddressSearch from "@/components/GoogleAddressSearch";

type WizardProductVariation = {
  tempId: string;
  name?: string;
  amount: string;
  unit?: string;
  price: string;
};

type WizardProduct = {
  tempId: string;
  title: string;
  imageUrl?: string;
  is_variable: boolean;
  price: string;
  unit: string;
  organic: boolean;
  fresh: boolean;
  is_service: boolean;
  stock: string;
  lowStockThreshold: string;
  variations: WizardProductVariation[];
};

export default function POSManagementPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [fairs, setFairs] = useState<any[]>([]);
  const [myPoints, setMyPoints] = useState<any[]>([]);

  // Wizard States
  const [step, setStep] = useState(1);

  // Step 1: Identidade
  const [posName, setPosName] = useState("");
  const [posType, setPosType] = useState<"barraca" | "loja_fisica">("barraca");
  const [bannerUrl, setBannerUrl] = useState("");

  // Step 2: Sincronização / Endereço (Loja Física)
  const [selectedFairIds, setSelectedFairIds] = useState<string[]>([]);
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>("");
  const [selectedCityFilter, setSelectedCityFilter] = useState<string>("");

  // Endereço states
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [neighborhood, setNeighborhood] = useState("");
  const [street, setStreet] = useState("");
  const [complement, setComplement] = useState("");
  const [fairType, setFairType] = useState("Loja Física");
  const [saleMode, setSaleMode] = useState("Varejo");
  const [periodicity, setPeriodicity] = useState("Diário");
  const [status, setStatus] = useState("Ativo");
  const [isFetchingCep, setIsFetchingCep] = useState(false);
  const [googleApiKey, setGoogleApiKey] = useState("");

  // Fetch Google Maps API Key from Database
  useEffect(() => {
    fetchPublicCredentialAction("google_maps").then((key) => {
      if (key) setGoogleApiKey(key);
    });
  }, []);

  // Schedule
  const initialSchedule = {
    domingo: { isOpen: false, time: "FECHADO" },
    segunda: { isOpen: true, time: "08:00 - 18:00" },
    terca: { isOpen: true, time: "08:00 - 18:00" },
    quarta: { isOpen: true, time: "08:00 - 18:00" },
    quinta: { isOpen: true, time: "08:00 - 18:00" },
    sexta: { isOpen: true, time: "08:00 - 18:00" },
    sabado: { isOpen: true, time: "08:00 - 12:00" },
  };
  const [schedule, setSchedule] = useState<any>(initialSchedule);
  const dayAbbrev: Record<string, string> = {
    domingo: "Dom", segunda: "Seg", terca: "Ter", quarta: "Qua",
    quinta: "Qui", sexta: "Sex", sabado: "Sáb",
  };

  // Step 3: Produtos
  const [wizardProducts, setWizardProducts] = useState<WizardProduct[]>([]);
  const [newProdName, setNewProdName] = useState("");
  const [newProdIsVariable, setNewProdIsVariable] = useState(false);
  const [newProdPrice, setNewProdPrice] = useState("");
  const [newProdUnit, setNewProdUnit] = useState(""); // Will default later
  const [newProdOrganic, setNewProdOrganic] = useState(false);
  const [newProdFresh, setNewProdFresh] = useState(false);
  const [newProdIsService, setNewProdIsService] = useState(false);
  const [newProdStock, setNewProdStock] = useState("");
  const [newProdThreshold, setNewProdThreshold] = useState("");
  const [newProdIsActive, setNewProdIsActive] = useState(true);

  // Dynamic Units
  const [globalUnits, setGlobalUnits] = useState<any[]>([]);

  // Variations State
  const [newProdVariations, setNewProdVariations] = useState<
    WizardProductVariation[]
  >([]);
  const [newVariationName, setNewVariationName] = useState("");
  const [newVariationAmount, setNewVariationAmount] = useState("");
  const [newVariationUnit, setNewVariationUnit] = useState("");
  const [newVariationPrice, setNewVariationPrice] = useState("");

  const [newProdImageUrl, setNewProdImageUrl] = useState("");

  // Autocomplete State
  const [productSuggestions, setProductSuggestions] = useState<any[]>([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);

  const [loadingFairs, setLoadingFairs] = useState(false);
  const [loadingPoints, setLoadingPoints] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [venderPosId, setVenderPosId] = useState<string | null>(null);
  const [venderPosName, setVenderPosName] = useState('');

  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [managingPoint, setManagingPoint] = useState<any>(null);
  const [managingProducts, setManagingProducts] = useState<any[]>([]);
  const [manageActiveTab, setManageActiveTab] = useState<
    "produtos" | "identidade"
  >("produtos");
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [isMobileFormVisible, setIsMobileFormVisible] = useState(false);

  // Identity Edit States
  const [editPosName, setEditPosName] = useState("");
  const [editPosBannerUrl, setEditPosBannerUrl] = useState("");
  const [editPosSelectedFairs, setEditPosSelectedFairs] = useState<string[]>(
    [],
  );
  const [isSavingIdentity, setIsSavingIdentity] = useState(false);

  // Promotion / Destaque Modal States
  const [promoProduct, setPromoProduct] = useState<any>(null);
  const [promoPrice, setPromoPrice] = useState("");
  const [promoLabel, setPromoLabel] = useState("Promoção da Semana");
  const [promoStart, setPromoStart] = useState("");
  const [promoEnd, setPromoEnd] = useState("");
  const [promoIsFeatured, setPromoIsFeatured] = useState(false);
  const [promoIsActive, setPromoIsActive] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);

  const openPromoModal = (p: any) => {
    setPromoProduct(p);
    setPromoPrice(p.promotion_price ? String(p.promotion_price) : "");
    setPromoLabel(p.promotion_label || "Promoção da Semana");
    setPromoStart(
      p.promotion_start_date ? p.promotion_start_date.slice(0, 10) : "",
    );
    setPromoEnd(p.promotion_end_date ? p.promotion_end_date.slice(0, 10) : "");
    setPromoIsFeatured(!!p.is_featured);
    setPromoIsActive(!!p.is_on_promotion);
  };

  const savePromo = async () => {
    if (!promoProduct) return;
    setSavingPromo(true);
    try {
      const updates: Record<string, any> = {
        is_featured: promoIsFeatured,
        is_on_promotion: promoIsActive,
        promotion_label: promoLabel || null,
        promotion_price: promoPrice
          ? parseFloat(promoPrice.replace(",", "."))
          : null,
        promotion_start_date: promoStart || null,
        promotion_end_date: promoEnd || null,
      };
      const res = await savePromoAction(promoProduct.id, updates);
      if (!res.success) throw new Error(res.error);
      // Update local list
      setManagingProducts((prev) =>
        prev.map((p) => (p.id === promoProduct.id ? { ...p, ...updates } : p)),
      );
      setPromoProduct(null);
    } catch (err: any) {
      alert("Erro ao salvar promoção: " + err.message);
    } finally {
      setSavingPromo(false);
    }
  };

  const discountPct =
    promoProduct &&
    promoPrice &&
    parseFloat(promoPrice.replace(",", ".")) > 0 &&
    parseFloat(promoProduct.price) > 0
      ? Math.round(
          (1 -
            parseFloat(promoPrice.replace(",", ".")) /
              parseFloat(promoProduct.price)) *
            100,
        )
      : 0;

  // Metrics State
  const [metrics, setMetrics] = useState({
    vendaTotalHoje: 0,
    visitantesHoje: 0,
    vendasPorPos: {} as Record<string, number>,
    visitantesPorPos: {} as Record<string, number>,
  });

  const openManageModal = async (point: any) => {
    setManagingPoint(point);
    setIsManageModalOpen(true);
    setManageActiveTab("produtos");

    // Preencher formulário de Identidade
    setEditPosName(point.name || "");
    setEditPosBannerUrl(point.banner_url || "");
    const currentFairs = (point.mktplace_feira_pos_fairs || [])
      .map((pf: any) => pf.fair?.id)
      .filter(Boolean);
    setEditPosSelectedFairs(currentFairs);

    fetchManageProducts(point.id);
  };

  const fetchManageProducts = async (posId: string) => {
    try {
      const res = await fetchManageProductsAction(posId);
      if (res.success && res.data) setManagingProducts(res.data);
    } catch (e) {
      console.error(e);
    }
  };

  const closeManageModal = () => {
    setIsManageModalOpen(false);
    setManagingPoint(null);
    setManagingProducts([]);
    setEditingProductId(null);
    // Clear product wizard fields so they don't carry over
    setNewProdName("");
    setNewProdImageUrl("");
    setNewProdIsVariable(false);
    setNewProdPrice("");
    setNewProdOrganic(false);
    setNewProdFresh(false);
    setNewProdIsService(false);
    setNewProdStock("");
    setNewProdThreshold("");
    setNewProdIsActive(true);
    setNewProdVariations([]);
    setIsMobileFormVisible(false);
  };

  const handleQuickAddProduct = async () => {
    if (!newProdName.trim() || !managingPoint) return;
    setIsSavingProduct(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = localStorage.getItem("user_id") || authData.user?.id;
      if (!userId) throw new Error("Usuário não autenticado");

      const productsToInsert: any[] = [];
      if (newProdIsVariable && newProdVariations.length > 0) {
        productsToInsert.push({
          producer_id: userId,
          pos_id: managingPoint.id,
          title: newProdName,
          price:
            parseFloat(newProdVariations[0]?.price) ||
            parseFloat(newProdPrice) ||
            0,
          unit: newProdIsService ? "serviço" : newProdUnit || newProdVariations[0]?.unit,
          is_organic: newProdIsService ? false : newProdOrganic,
          tags: newProdIsService ? [] : newProdFresh ? ["Frescor Diário"] : [],
          stock: newProdIsService ? 0 : parseInt(newProdStock) || 0,
          low_stock_threshold: newProdIsService ? 0 : parseInt(newProdThreshold) || 0,
          is_active: newProdIsActive,
          description: "",
          image_url: newProdImageUrl || null,
          is_variable: true,
          variations: newProdVariations,
        });
      } else {
        productsToInsert.push({
          producer_id: userId,
          pos_id: managingPoint.id,
          title: newProdName,
          price: parseFloat(newProdPrice) || 0,
          unit: newProdIsService ? "serviço" : newProdUnit,
          is_organic: newProdIsService ? false : newProdOrganic,
          tags: newProdIsService ? [] : newProdFresh ? ["Frescor Diário"] : [],
          stock: newProdIsService ? 0 : parseInt(newProdStock) || 0,
          low_stock_threshold: newProdIsService ? 0 : parseInt(newProdThreshold) || 0,
          is_active: newProdIsActive,
          description: "",
          image_url: newProdImageUrl || null,
          is_variable: false,
          variations: [],
        });
      }

      const res = await quickAddProductAction({
        isEdit: !!editingProductId,
        editingProductId,
        productData: productsToInsert,
      });
      if (!res.success) throw new Error(res.error);
      if (editingProductId) setEditingProductId(null);

      // Reset fields
      setNewProdName("");
      setNewProdImageUrl("");
      setNewProdIsVariable(false);
      setNewProdPrice("");
      setNewProdOrganic(false);
      setNewProdFresh(false);
      setNewProdIsService(false);
      setNewProdStock("");
      setNewProdThreshold("");
      setNewProdIsActive(true);
      setNewProdVariations([]);

      // Refresh list
      fetchManageProducts(managingPoint.id);
      setIsMobileFormVisible(false);
    } catch (e: any) {
      alert(e.message || "Erro ao adicionar produto.");
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDeleteManageProduct = async (productId: string) => {
    if (!confirm("Excluir este produto da barraca?")) return;
    try {
      const res = await deleteProductAction(productId);
      if (!res.success) throw new Error(res.error);
      setManagingProducts((prev) => prev.filter((p) => p.id !== productId));
    } catch (e) {
      alert("Erro ao excluir.");
    }
  };

  const handleEditManageProduct = (p: any) => {
    setEditingProductId(p.id);
    setNewProdName(p.title);
    setNewProdPrice(p.price?.toString() || "");
    setNewProdUnit(p.unit);
    setNewProdOrganic(p.is_organic);
    setNewProdFresh(p.tags?.includes("Frescor Diário") || false);
    setNewProdIsService(p.unit === "serviço");
    setNewProdStock(p.stock?.toString() || "");
    setNewProdThreshold(p.low_stock_threshold?.toString() || "0");
    setNewProdIsActive(p.is_active !== false);
    setNewProdImageUrl(p.image_url || "");
    setNewProdIsVariable(p.is_variable || false);
    setNewProdVariations(p.variations || []);
    setIsMobileFormVisible(true);
  };

  // --- BUSCA DE CEP ---
  useEffect(() => {
    async function fetchAddressByCep(cep: string) {
      if (cep.length !== 8) return;
      setIsFetchingCep(true);
      try {
        // 1. Busca no ViaCEP para preencher Endereço, Bairro, Cidade e UF
        const viaCepRes = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        const viaCepData = await viaCepRes.json();

        if (!viaCepData.erro) {
          setCity(viaCepData.localidade || "");
          setState(viaCepData.uf || "");
          setNeighborhood(viaCepData.bairro || "");
          setStreet(viaCepData.logradouro || "");
          setComplement(viaCepData.complemento || "");
        }

        // 2. Busca Geocoding API para pegar as Coordenadas (Latitude/Longitude)
        const apiKey =
          googleApiKey || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
        if (apiKey) {
          // Construindo um termo de busca limpo, ignorando campos vazios
          const addressParts = viaCepData.erro
            ? [cep]
            : [
                viaCepData.logradouro,
                viaCepData.bairro,
                viaCepData.localidade,
                viaCepData.uf,
                cep,
              ];
          const addressQuery = addressParts.filter(Boolean).join(", ");

          const geoRes = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(addressQuery)}&key=${apiKey}`,
          );
          const geoData = await geoRes.json();
          if (geoData.results && geoData.results.length > 0) {
            const { lat, lng } = geoData.results[0].geometry.location;
            setLat(lat);
            setLng(lng);
          } else {
            console.warn(
              "Geocoding API não encontrou resultados para:",
              addressQuery,
            );
          }
        } else {
          console.error(
            "Chave da API do Google Maps não encontrada nas variáveis de ambiente nem no Banco de Dados!",
          );
        }
      } catch (err) {
        console.error("Erro ao buscar CEP:", err);
      } finally {
        setIsFetchingCep(false);
      }
    }

    const cleanCep = zipCode.replace(/\D/g, "");
    if (cleanCep.length === 8) {
      fetchAddressByCep(cleanCep);
    }
  }, [zipCode, googleApiKey]);

  useEffect(() => {
    fetchMyPoints();
    fetchUnits();
    fetchPosMetricsAction().then((res) => {
      if (res.success) {
        setMetrics((prev) => ({
          ...prev,
          vendaTotalHoje: res.vendaTotalHoje,
          vendasPorPos: res.vendaPorPos,
        }));
      }
    });
  }, []);

  const fetchUnits = async () => {
    try {
      const { data } = await supabase
        .from("mktplace_feira_measurement_units")
        .select("*")
        .order("name");
      if (data && data.length > 0) {
        setGlobalUnits(data);
        setNewProdUnit(data[0].abbreviation);
      }
    } catch (e) {
      console.error("Erro ao carregar unidades", e);
    }
  };

  useEffect(() => {
    if ((isModalOpen || isManageModalOpen) && fairs.length === 0) {
      fetchFairs();
    }
  }, [isModalOpen, isManageModalOpen, fairs.length]);

  useEffect(() => {
    const handleClickOutside = () => setActiveMenuId(null);
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  useEffect(() => {
    const searchProducts = async () => {
      if (newProdName.trim().length < 2) {
        setProductSuggestions([]);
        return;
      }
      setIsSearchingProducts(true);
      try {
        const res = await fetchProductSuggestionsAction(newProdName.trim());
        if (!res.success) throw new Error(res.error);

        const seen = new Set<string>();
        const results: any[] = [];
        for (const r of res.data ?? []) {
          const key = r.title.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            results.push(r);
          }
        }

        setProductSuggestions(results);
      } catch (e) {
        console.error(e);
      } finally {
        setIsSearchingProducts(false);
      }
    };

    const timer = setTimeout(() => {
      searchProducts();
    }, 300);
    return () => clearTimeout(timer);
  }, [newProdName]);

  const fetchFairs = async () => {
    setLoadingFairs(true);
    try {
      const { data } = await supabase
        .from(getTableName("fairs"))
        .select("*")
        .order("name");
      if (data) setFairs(data);
    } catch (error) {
      console.error("Erro ao buscar feiras", error);
    } finally {
      setLoadingFairs(false);
    }
  };

  const handleToggleProductVisibility = async (
    productId: string,
    currentStatus: boolean,
  ) => {
    try {
      const res = await toggleProductActiveAction(productId, !currentStatus);
      if (!res.success) throw new Error(res.error);
      setManagingProducts((prev) =>
        prev.map((p) =>
          p.id === productId ? { ...p, is_active: !currentStatus } : p,
        ),
      );
    } catch (e) {
      console.error("Erro ao alterar visibilidade", e);
      alert("Erro ao alterar visibilidade do produto.");
    }
  };

  const handleSaveIdentity = async () => {
    if (!editPosName.trim() || !managingPoint) return;
    setIsSavingIdentity(true);
    try {
      const res = await saveIdentityAction({
        managingPointId: managingPoint.id,
        posType,
        editPosName,
        editPosBannerUrl,
        editPosSelectedFairs,
        address: street,
        city,
        state,
        zipCode,
        lat,
        lng,
      });
      if (!res.success) throw new Error(res.error);

      alert("Configurações da loja salvas com sucesso!");
      fetchMyPoints();

      setManagingPoint({
        ...managingPoint,
        name: editPosName,
        banner_url: editPosBannerUrl,
        mktplace_feira_pos_fairs: editPosSelectedFairs.map((fid) => ({
          fair: fairs.find((f) => f.id === fid),
        })),
      });
    } catch (e: any) {
      alert(e.message || "Erro ao salvar identidade");
    } finally {
      setIsSavingIdentity(false);
    }
  };

  const fetchMyPoints = async () => {
    setLoadingPoints(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = localStorage.getItem("user_id") || authData.user?.id;
      if (!userId) return;

      const res = await fetchMyPointsAction(userId);
      if (res.success && res.data) {
        setMyPoints(res.data);
      } else {
        setMyPoints([]);
      }
    } catch (error) {
      console.error("Erro ao buscar meus pontos", error);
    } finally {
      setLoadingPoints(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setBannerUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleProductImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Convert to base64 and upload via server action (bypasses storage RLS)
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result as string;
      const ext = file.name.split('.').pop() ?? 'jpg';
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const res = await uploadImageAction({ base64, fileName, folder: 'products' });
      if (res.success && res.url) {
        setNewProdImageUrl(res.url);
      } else {
        // Fallback: use base64 directly (stored in DB as data URL)
        setNewProdImageUrl(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddFair = (fairId: string) => {
    if (!fairId) return;
    if (!selectedFairIds.includes(fairId)) {
      setSelectedFairIds([...selectedFairIds, fairId]);
    }
  };

  const handleRemoveFair = (fairId: string) => {
    setSelectedFairIds(selectedFairIds.filter((id) => id !== fairId));
  };

  const handleSelectSuggestion = (prod: any) => {
    setNewProdName(prod.title);
    setNewProdImageUrl(prod.image_url || "");
    if (prod.unit) setNewProdUnit(prod.unit);
    if (prod.is_organic !== undefined) setNewProdOrganic(prod.is_organic);
    if (Array.isArray(prod.tags) && prod.tags.includes("Frescor Diário"))
      setNewProdFresh(true);
    setProductSuggestions([]);
  };

  const addVariation = () => {
    if (!newVariationAmount || !newVariationPrice) return;
    setNewProdVariations([
      ...newProdVariations,
      {
        tempId: Math.random().toString(36).substring(7),
        name: newVariationName,
        amount: newVariationAmount,
        unit: newVariationUnit || newProdUnit,
        price: newVariationPrice,
      },
    ]);
    setNewVariationName("");
    setNewVariationAmount("");
    setNewVariationPrice("");
    // Keep newVariationUnit as the last selected or default
  };

  const removeVariation = (id: string) => {
    setNewProdVariations(newProdVariations.filter((v) => v.tempId !== id));
  };

  const addWizardProduct = () => {
    if (!newProdName.trim()) return;
    if (!newProdImageUrl) {
      alert("Por favor, adicione uma foto para o produto (ela é obrigatória).");
      return;
    }
    if (newProdIsVariable && newProdVariations.length === 0) {
      alert(
        "Adicione pelo menos uma variação (peso e valor) para o produto variável!",
      );
      return;
    }

    setWizardProducts([
      ...wizardProducts,
      {
        tempId: Math.random().toString(36).substring(7),
        title: newProdName,
        imageUrl: newProdImageUrl || undefined,
        is_variable: newProdIsVariable,
        price: newProdPrice || "0",
        unit: newProdIsService ? "serviço" : newProdUnit,
        organic: newProdIsService ? false : newProdOrganic,
        fresh: newProdIsService ? false : newProdFresh,
        is_service: newProdIsService,
        stock: newProdIsService ? "0" : newProdStock || "0",
        lowStockThreshold: newProdIsService ? "0" : newProdThreshold || "0",
        variations: newProdIsVariable ? [...newProdVariations] : [],
      },
    ]);

    // Reset Form
    setNewProdName("");
    setNewProdPrice("");
    setNewProdIsVariable(false);
    setNewProdImageUrl("");
    if (globalUnits.length > 0) setNewProdUnit(globalUnits[0].abbreviation);
    setNewProdOrganic(false);
    setNewProdFresh(false);
    setNewProdIsService(false);
    setNewProdStock("");
    setNewProdThreshold("");
    setNewProdVariations([]);
  };

  const removeWizardProduct = (id: string) => {
    setWizardProducts(wizardProducts.filter((p) => p.tempId !== id));
  };

  const editWizardProduct = (id: string) => {
    const prod = wizardProducts.find((p) => p.tempId === id);
    if (!prod) return;

    setNewProdName(prod.title);
    setNewProdImageUrl(prod.imageUrl || "");
    setNewProdIsVariable(prod.is_variable);
    setNewProdPrice(prod.price);
    setNewProdUnit(prod.unit);
    setNewProdOrganic(prod.organic);
    setNewProdFresh(prod.fresh);
    setNewProdIsService(prod.is_service);
    setNewProdStock(prod.stock);
    setNewProdThreshold(prod.lowStockThreshold);
    setNewProdVariations([...prod.variations]);

    // Remove it from the list so the user can edit and add it again
    removeWizardProduct(id);
  };

  const handleSaveWizard = async () => {
    setSaving(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = localStorage.getItem("user_id") || authData.user?.id;
      if (!userId) throw new Error("Usuário não autenticado");

      if (!posName.trim())
        throw new Error("O nome do Ponto de Venda é obrigatório.");
      const userEmail =
        authData.user?.email || `user_${userId.substring(0, 6)}@feira.casa`;

      const productsToInsert: any[] = [];
      if (wizardProducts.length > 0) {
        wizardProducts.forEach((p) => {
          if (p.is_variable && p.variations.length > 0) {
            productsToInsert.push({
              producer_id: userId,
              title: p.title,
              price:
                parseFloat(p.variations[0]?.price) || parseFloat(p.price) || 0,
              unit: p.unit || p.variations[0]?.unit,
              is_organic: p.organic,
              tags: p.fresh ? ["Frescor Diário"] : [],
              stock: parseInt(p.stock) || 0,
              low_stock_threshold: parseInt(p.lowStockThreshold) || 0,
              description: "",
              image_url: p.imageUrl || null,
              is_variable: true,
              variations: p.variations,
            });
          } else {
            productsToInsert.push({
              producer_id: userId,
              title: p.title,
              price: parseFloat(p.price) || 0,
              unit: p.unit,
              is_organic: p.organic,
              tags: p.fresh ? ["Frescor Diário"] : [],
              stock: parseInt(p.stock) || 0,
              low_stock_threshold: parseInt(p.lowStockThreshold) || 0,
              description: "",
              image_url: p.imageUrl || null,
              is_variable: false,
              variations: [],
            });
          }
        });
      }

      const res = await createPosWizardAction({
        userId,
        userEmail,
        posName,
        posType,
        bannerUrl,
        address,
        city,
        state,
        zipCode,
        lat,
        lng,
        selectedFairIds,
        productsToInsert,
        schedule,
        fairType,
        saleMode,
        periodicity,
      });
      if (!res.success) throw new Error(res.error);

      closeModal();
      fetchMyPoints();
    } catch (error: any) {
      alert(error.message || "Erro ao salvar o Wizard.");
    } finally {
      setSaving(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setStep(1);
    setPosName("");
    setBannerUrl("");
    setSelectedFairIds([]);
    setSelectedStateFilter("");
    setSelectedCityFilter("");
    setWizardProducts([]);
    setNewProdName("");
    setNewProdImageUrl("");
    setNewProdIsVariable(false);
    setNewProdPrice("");
    setNewProdOrganic(false);
    setNewProdFresh(false);
    setNewProdIsService(false);
    setNewProdStock("");
    setNewProdThreshold("");
    setNewProdVariations([]);

    // Clear Address
    setAddress("");
    setCity("");
    setState("");
    setZipCode("");
    setLat(null);
    setLng(null);

    // Clear Step 2 extras
    setFairType("Loja Física");
    setSaleMode("Varejo");
    setPeriodicity("Diário");
    setSchedule(initialSchedule);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      alert("Seu navegador não suporta detecção de localização.");
      return;
    }
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setDetectingLocation(false);
      },
      (error) => {
        alert("Não foi possível detectar sua localização: " + error.message);
        setDetectingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleDeletePoint = async (recordId: string, posName: string) => {
    if (
      !confirm(
        `Tem certeza que deseja remover "${posName}" dos seus pontos de venda?`,
      )
    )
      return;
    try {
      const res = await deletePosAction(recordId);
      if (!res.success) throw new Error(res.error);
      setMyPoints((prev) => prev.filter((p) => p.id !== recordId));
    } catch (error: any) {
      alert(error.message || "Erro ao remover ponto");
    }
  };

  const toggleMenu = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setActiveMenuId(activeMenuId === id ? null : id);
  };

  return (
    <div className="pos-container font-['Be_Vietnam_Pro']">
      <header className="page-header">
        <div>
          <h1 className="text-[28px] font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight mb-1">
            Pontos de Venda e Venda Diária
          </h1>
          <p className="text-[#707a6f] font-medium">
            Gerencie suas bancas físicas e acompanhe o desempenho
          </p>
        </div>
        <button className="add-btn" onClick={() => setIsModalOpen(true)}>
          <Plus size={18} /> Novo Ponto de Venda
        </button>
      </header>

      <section className="stats-row">
        <div className="stat-card">
          <div className="stat-icon sales">
            <TrendingUp size={24} />
          </div>
          <div>
            <span className="label">Venda Total Hoje</span>
            <h3 className="font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] text-2xl">
              R$ {metrics.vendaTotalHoje.toFixed(2).replace(".", ",")}
            </h3>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon visitors">
            <Users size={24} />
          </div>
          <div>
            <span className="label">Visitantes Hoje</span>
            <h3 className="font-black text-gray-400 font-['Plus_Jakarta_Sans'] text-lg">
              Em breve
            </h3>
          </div>
        </div>
      </section>

      {loadingPoints ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-[#fc6c29]" size={40} />
        </div>
      ) : myPoints.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-[#efeee9]">
          <MapPin size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="font-black text-xl text-[#1b1c19]">
            Nenhum ponto de venda cadastrado
          </h3>
          <p className="text-[#707a6f] mt-2 mb-6">
            Adicione uma feira para começar a gerenciar suas vendas.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-[#fc6c29] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#e0561b] transition-colors"
          >
            <Plus size={18} /> Adicionar Agora
          </button>
        </div>
      ) : (
        <div className="points-list">
          {myPoints.map((point) => {
            const firstFairLink = point.mktplace_feira_pos_fairs?.[0];
            const fair = firstFairLink ? firstFairLink.fair : null;

            return (
              <div
                key={point.id}
                className="point-card relative group rounded-3xl"
                style={{ borderRadius: "32px" }}
              >
                {point.banner_url && (
                  <div
                    className="absolute top-0 left-0 right-0 h-24 bg-gray-200 z-0 opacity-20 group-hover:opacity-30 transition-opacity overflow-hidden"
                    style={{
                      borderTopLeftRadius: "32px",
                      borderTopRightRadius: "32px",
                    }}
                  >
                    <img
                      src={point.banner_url}
                      className="w-full h-full object-cover"
                      alt="Banner"
                    />
                  </div>
                )}

                <div className="point-header relative z-10">
                  <div className="point-main-info mt-4">
                    <div className={`status-dot bg-green-500`}></div>
                    <div>
                      <h3 className="font-black text-[#1b1c19] text-xl font-['Plus_Jakarta_Sans']">
                        {point.name}
                      </h3>
                      <p className="text-xs font-bold text-[#fc6c29] uppercase tracking-wider">
                        {point.type === "loja_fisica"
                          ? "Loja Física"
                          : "Barraca de Feira"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="point-details relative z-10">
                  <div className="detail">
                    <Calendar size={16} className="text-gray-400" />
                    <span className="font-medium">
                      {point.schedule
                        ? Object.entries(point.schedule)
                            .filter(([, v]: any) => v.isOpen)
                            .map(([d]) => dayAbbrev[d] || d)
                            .join(", ") || "Nenhum dia configurado"
                        : "Confirme os dias"}
                    </span>
                  </div>
                  <div className="detail">
                    <Clock size={16} className="text-gray-400" />
                    <span className="font-medium">
                      {point.schedule
                        ? (Object.values(point.schedule) as any[]).find((v) => v.isOpen)
                            ?.time || "FECHADO"
                        : "07:00 - 13:00 (Padrão)"}
                    </span>
                  </div>
                  {fair ? (
                    <div className="detail mt-1">
                      <MapPin size={16} className="text-[#fc6c29]" />
                      <span
                        className="font-medium text-[#fc6c29] truncate"
                        title={`${fair.location}, ${fair.city}`}
                      >
                        Em: {fair.name} ({fair.city}){" "}
                        {point.mktplace_feira_pos_fairs.length > 1
                          ? `+ ${point.mktplace_feira_pos_fairs.length - 1} feiras`
                          : ""}
                      </span>
                    </div>
                  ) : (
                    <div className="detail mt-1 text-gray-400">
                      <MapPin size={16} />
                      <span className="font-medium italic">
                        Ponto de venda fixo / Sem feira
                      </span>
                    </div>
                  )}
                </div>

                <div className="point-performance">
                  <div className="perf-item">
                    <span className="perf-label">Venda Hoje</span>
                    <span className="perf-value">
                      R${" "}
                      {(metrics.vendasPorPos[point.id] || 0)
                        .toFixed(2)
                        .replace(".", ",")}
                    </span>
                  </div>
                  <div className="perf-item">
                    <span className="perf-label">Visitantes</span>
                    <span className="perf-value text-gray-400">Em breve</span>
                  </div>
                </div>

                <div className="point-actions relative z-10 mt-4 flex flex-col gap-2 border-t border-[#efeee9] pt-4">
                  <button
                    onClick={() => { setVenderPosId(point.id); setVenderPosName(point.name); }}
                    className="w-full flex items-center justify-center gap-2 bg-[#1b1c19] text-white hover:bg-black font-bold py-2.5 rounded-xl transition-colors"
                  >
                    <ShoppingCart size={18} /> Nova Venda Presencial
                  </button>
                  <Link
                    href={`/portal/feirante/pos/${point.id}/fechar`}
                    className="w-full flex items-center justify-center gap-2 bg-amber-50 text-amber-700 hover:bg-amber-100 font-bold py-2.5 rounded-xl transition-colors border border-amber-200"
                  >
                    Fechar Feira · Registrar Sobras
                  </Link>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openManageModal(point)}
                      className="flex-1 flex items-center justify-center gap-2 bg-[#fff8f5] text-[#fc6c29] hover:bg-[#ffece4] font-bold py-2.5 rounded-xl transition-colors"
                    >
                      <Settings2 size={18} /> Editar
                    </button>
                    <button
                      onClick={() => handleDeletePoint(point.id, point.name)}
                      className="flex items-center justify-center bg-red-50 text-red-500 hover:bg-red-100 font-bold p-2.5 px-3 rounded-xl transition-colors"
                      title="Excluir Loja"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL WIZARD (80% da tela) */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm font-['Be_Vietnam_Pro']"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100vw",
            height: "100vh",
          }}
        >
          <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[92vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl animate-in zoom-in-95 duration-300 relative flex flex-col overflow-hidden">
            {/* Header do Modal / Stepper */}
            <div className="flex-none px-5 sm:px-10 pt-6 sm:pt-10 pb-4 sm:pb-6 border-b border-[#efeee9] bg-white relative z-10">
              <button
                onClick={closeModal}
                className="absolute top-4 right-4 sm:top-8 sm:right-8 text-gray-400 hover:text-gray-600 bg-gray-100 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors"
              >
                <X size={24} />
              </button>
              <h3 className="text-xl sm:text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight mb-4 sm:mb-6 pr-10">
                Novo Ponto de Venda
              </h3>

              <div className="flex gap-4">
                <div
                  className={`flex-1 h-2 rounded-full ${step >= 1 ? "bg-[#fc6c29]" : "bg-gray-100"} transition-colors duration-300`}
                ></div>
                <div
                  className={`flex-1 h-2 rounded-full ${step >= 2 ? "bg-[#fc6c29]" : "bg-gray-100"} transition-colors duration-300`}
                ></div>
                <div
                  className={`flex-1 h-2 rounded-full ${step >= 3 ? "bg-[#fc6c29]" : "bg-gray-100"} transition-colors duration-300`}
                ></div>
              </div>
              <div className="flex justify-between mt-2 px-1">
                <span
                  className={`text-xs font-bold uppercase tracking-widest ${step >= 1 ? "text-[#fc6c29]" : "text-gray-400"}`}
                >
                  1. Identidade
                </span>
                <span
                  className={`text-xs font-bold uppercase tracking-widest ${step >= 2 ? "text-[#fc6c29]" : "text-gray-400"}`}
                >
                  2. Sincronização
                </span>
                <span
                  className={`text-xs font-bold uppercase tracking-widest ${step >= 3 ? "text-[#fc6c29]" : "text-gray-400"}`}
                >
                  3. Produtos
                </span>
              </div>
            </div>

            {/* Corpo do Modal - Rolável */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-10 bg-[#fbfaf5]/30">
              {/* ETAPA 1 */}
              {step === 1 && (
                <div className="animate-in fade-in slide-in-from-right-8 duration-500 max-w-4xl mx-auto">
                  <h4 className="text-2xl font-black text-[#1b1c19] mb-8 font-['Plus_Jakarta_Sans']">
                    Crie a identidade do seu Ponto
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                          Nome da Barraca / Loja
                        </label>
                        <input
                          type="text"
                          value={posName}
                          onChange={(e) => setPosName(e.target.value)}
                          placeholder="Ex: Barraca do Zé (Asa Norte)"
                          className="w-full bg-white rounded-[16px] px-5 py-4 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-lg text-[#1b1c19] shadow-sm"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                          Tipo de Ponto
                        </label>
                        <select
                          value={posType}
                          onChange={(e) => setPosType(e.target.value as any)}
                          className="w-full bg-white rounded-[16px] px-5 py-4 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-base text-[#1b1c19] shadow-sm"
                        >
                          <option value="barraca">
                            Barraca em Feira Livre
                          </option>
                          <option value="loja_fisica">
                            Loja Física / Ponto Fixo
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                        Foto / Banner
                      </label>
                      <div className="bg-white border-2 border-dashed border-[#efeee9] rounded-[24px] h-[200px] flex flex-col items-center justify-center relative overflow-hidden group hover:border-[#fc6c29] transition-colors cursor-pointer">
                        {bannerUrl ? (
                          <img
                            src={bannerUrl}
                            className="w-full h-full object-cover absolute inset-0"
                            alt="Preview"
                          />
                        ) : (
                          <>
                            <div className="w-16 h-16 bg-orange-50 rounded-full flex items-center justify-center text-orange-500 mb-4 group-hover:scale-110 transition-transform">
                              <ImageIcon size={28} />
                            </div>
                            <span className="font-bold text-[#707a6f]">
                              Clique para fazer upload
                            </span>
                            <span className="text-xs text-gray-400 mt-1">
                              Ou cole a URL da imagem abaixo
                            </span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer z-10"
                        />
                      </div>

                      <input
                        type="text"
                        value={bannerUrl}
                        onChange={(e) => setBannerUrl(e.target.value)}
                        placeholder="Ou cole o link (URL) da imagem aqui..."
                        className="w-full mt-4 bg-white rounded-[16px] px-5 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-medium text-sm text-[#1b1c19] shadow-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ETAPA 2 */}
              {step === 2 && (
                <div className="animate-in fade-in slide-in-from-right-8 duration-500 max-w-4xl mx-auto">
                  {posType === "loja_fisica" ? (
                    <>
                      <h4 className="text-2xl font-black text-[#1b1c19] mb-2 font-['Plus_Jakarta_Sans']">
                        Onde sua loja fica?
                      </h4>
                      <p className="text-[#707a6f] font-medium mb-6">
                        Busque o endereço do seu estabelecimento fixo para
                        exibição no mapa e cálculo de frete.
                      </p>

                      <div className="bg-white p-8 rounded-[24px] border border-[#efeee9] shadow-sm mb-6">
                        <GoogleAddressSearch
                          apiKey={googleApiKey}
                          onAddressSelect={(data) => {
                            setAddress(data.address);
                            setCity(data.city);
                            setState(data.state);
                            setZipCode(data.zipCode);
                            setLat(data.lat);
                            setLng(data.lng);
                            setNeighborhood(data.neighborhood || "");
                            setStreet(data.street || "");
                          }}
                        />

                        {/* Extra Fields matching screenshot */}
                        <div className="mt-8 space-y-6">
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2 relative">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                CEP (Busca)
                              </label>
                              <div className="relative">
                                <input
                                  type="text"
                                  value={zipCode}
                                  onChange={(e) =>
                                    setZipCode(
                                      e.target.value
                                        .replace(/\D/g, "")
                                        .substring(0, 8),
                                    )
                                  }
                                  placeholder="00000-000"
                                  className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                                />
                                {isFetchingCep && (
                                  <Loader2
                                    size={16}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-orange-500 animate-spin"
                                  />
                                )}
                              </div>
                            </div>
                            <div className="space-y-2">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                Nome da Loja
                              </label>
                              <input
                                type="text"
                                value={posName}
                                onChange={(e) => setPosName(e.target.value)}
                                placeholder="Ex: Loja do Produtor"
                                className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-12 gap-4">
                            <div className="space-y-2 col-span-8">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                Cidade
                              </label>
                              <input
                                type="text"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                placeholder="Rio Verde"
                                className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                              />
                            </div>
                            <div className="space-y-2 col-span-4">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                UF
                              </label>
                              <input
                                type="text"
                                value={state}
                                onChange={(e) => setState(e.target.value)}
                                placeholder="GO"
                                className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                Bairro
                              </label>
                              <input
                                type="text"
                                value={neighborhood}
                                onChange={(e) =>
                                  setNeighborhood(e.target.value)
                                }
                                placeholder="Ex: Asa Norte"
                                className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                Rua / Endereço
                              </label>
                              <input
                                type="text"
                                value={street}
                                onChange={(e) => setStreet(e.target.value)}
                                placeholder="Ex: SCLN 310 Bloco B"
                                className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Complemento (Opcional)
                            </label>
                            <input
                              type="text"
                              value={complement}
                              onChange={(e) => setComplement(e.target.value)}
                              placeholder="Ex: Próximo ao mercado..."
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Coordenadas Geográficas */}
                      <div className="bg-white p-8 rounded-[24px] border border-[#efeee9] shadow-sm mb-6">
                        <div className="flex justify-between items-center mb-4">
                          <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                            Coordenadas Geográficas
                          </label>
                          <button
                            type="button"
                            onClick={handleDetectLocation}
                            disabled={detectingLocation}
                            className="text-xs font-bold text-green-700 uppercase disabled:opacity-50"
                          >
                            {detectingLocation ? "Detectando..." : "Detectar no Mapa"}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Latitude
                            </label>
                            <input
                              type="text"
                              value={lat || ""}
                              onChange={(e) => setLat(Number(e.target.value))}
                              placeholder="Ex: -15.793889"
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Longitude
                            </label>
                            <input
                              type="text"
                              value={lng || ""}
                              onChange={(e) => setLng(Number(e.target.value))}
                              placeholder="Ex: -47.882778"
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Outras Infos */}
                      <div className="bg-white p-8 rounded-[24px] border border-[#efeee9] shadow-sm mb-6">
                        <div className="grid grid-cols-2 gap-4 mb-4">
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Tipo de Ponto
                            </label>
                            <select
                              value={fairType}
                              onChange={(e) => setFairType(e.target.value)}
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19] cursor-pointer"
                            >
                              <option>Loja Física</option>
                              <option>Feira Livre</option>
                            </select>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Modalidade de Venda
                            </label>
                            <select
                              value={saleMode}
                              onChange={(e) => setSaleMode(e.target.value)}
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19] cursor-pointer"
                            >
                              <option>Varejo</option>
                              <option>Atacado</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Periodicidade
                            </label>
                            <select
                              value={periodicity}
                              onChange={(e) => setPeriodicity(e.target.value)}
                              className="w-full bg-white rounded-[12px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19] cursor-pointer"
                            >
                              <option>Diário</option>
                              <option>Semanal</option>
                            </select>
                          </div>
                          <div className="space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Status
                            </label>
                            <div className="w-full bg-gray-50 rounded-[12px] px-4 py-3 border border-[#efeee9] font-bold text-sm text-gray-400">
                              Definido pela aprovação do seu cadastro
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Horários de Funcionamento */}
                      <div className="bg-white p-8 rounded-[24px] border border-[#efeee9] shadow-sm mb-6">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1 mb-4 block">
                          Horários de Funcionamento
                        </label>
                        <div className="space-y-3 h-[250px] overflow-y-auto pr-2 custom-scrollbar">
                          {[
                            "domingo",
                            "segunda",
                            "terca",
                            "quarta",
                            "quinta",
                            "sexta",
                            "sabado",
                          ].map((day) => (
                            <div
                              key={day}
                              className="flex items-center justify-between p-3 border border-[#efeee9] rounded-[12px]"
                            >
                              <label className="flex items-center gap-3 cursor-pointer">
                                <input
                                  type="checkbox"
                                  className="w-4 h-4 text-[#fc6c29] focus:ring-[#fc6c29] border-gray-300 rounded"
                                  checked={schedule[day].isOpen}
                                  onChange={(e) =>
                                    setSchedule({
                                      ...schedule,
                                      [day]: {
                                        ...schedule[day],
                                        isOpen: e.target.checked,
                                        time: e.target.checked
                                          ? "08:00 - 18:00"
                                          : "FECHADO",
                                      },
                                    })
                                  }
                                />
                                <span className="font-bold text-sm text-[#1b1c19] capitalize">
                                  {day
                                    .replace("terca", "terça")
                                    .replace("sabado", "sábado")}
                                </span>
                              </label>
                              {schedule[day].isOpen ? (
                                <input
                                  type="text"
                                  value={schedule[day].time}
                                  onChange={(e) =>
                                    setSchedule({
                                      ...schedule,
                                      [day]: {
                                        ...schedule[day],
                                        time: e.target.value,
                                      },
                                    })
                                  }
                                  className="text-sm font-bold text-gray-700 bg-transparent text-right outline-none w-[120px]"
                                />
                              ) : (
                                <span className="text-xs font-bold text-gray-300 uppercase">
                                  Fechado
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <h4 className="text-2xl font-black text-[#1b1c19] mb-2 font-['Plus_Jakarta_Sans']">
                        Onde esta barraca vai operar?
                      </h4>
                      <p className="text-[#707a6f] font-medium mb-6">
                        Vincule sua banca às feiras em que você participa.
                      </p>

                      {loadingFairs ? (
                        <div className="flex items-center gap-3 text-gray-500 bg-white p-6 rounded-[20px] border border-orange-100 font-bold">
                          <Loader2
                            size={20}
                            className="animate-spin text-[#fc6c29]"
                          />{" "}
                          Carregando feiras...
                        </div>
                      ) : (
                        (() => {
                          // Group fairs by state → city
                          const userCity = (() => {
                            try {
                              const r = localStorage.getItem("feira_region");
                              if (r)
                                return ((JSON.parse(r).label as string) || "")
                                  .split("·")[0]
                                  .trim()
                                  .toLowerCase();
                            } catch {}
                            return "";
                          })();

                          const grouped: Record<
                            string,
                            Record<string, typeof fairs>
                          > = {};
                          const nearby: typeof fairs = [];

                          for (const f of fairs) {
                            const state = f.state || "Outros";
                            const city = f.city || "Outros";
                            if (!grouped[state]) grouped[state] = {};
                            if (!grouped[state][city])
                              grouped[state][city] = [];
                            grouped[state][city].push(f);
                            if (
                              userCity &&
                              city.toLowerCase().includes(userCity)
                            ) {
                              nearby.push(f);
                            }
                          }

                          const statesList = Object.keys(grouped).sort((a, b) =>
                            a.localeCompare(b),
                          );
                          const citiesList =
                            selectedStateFilter && grouped[selectedStateFilter]
                              ? Object.keys(grouped[selectedStateFilter]).sort(
                                  (a, b) => a.localeCompare(b),
                                )
                              : [];
                          const visibleFairs =
                            selectedStateFilter &&
                            selectedCityFilter &&
                            grouped[selectedStateFilter]?.[selectedCityFilter]
                              ? grouped[selectedStateFilter][selectedCityFilter]
                              : [];

                          return (
                            <div className="space-y-6">
                              {/* Próximas a você */}
                              {nearby.length > 0 && !selectedStateFilter && (
                                <div>
                                  <p className="text-[10px] font-black uppercase tracking-widest text-[#fc6c29] mb-2 flex items-center gap-1.5">
                                    <MapPin size={10} /> Próximas a você
                                  </p>
                                  <div className="bg-white border border-orange-100 rounded-[20px] overflow-hidden divide-y divide-[#f5f4ef]">
                                    {nearby.map((f) => {
                                      const sel = selectedFairIds.includes(
                                        f.id,
                                      );
                                      return (
                                        <button
                                          key={f.id}
                                          onClick={() =>
                                            !sel && handleAddFair(f.id)
                                          }
                                          disabled={sel}
                                          className={`w-full flex items-center gap-3 px-5 py-3.5 text-left transition-colors ${sel ? "bg-orange-50 cursor-default" : "hover:bg-orange-50/60"}`}
                                        >
                                          <div
                                            className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${sel ? "bg-[#fc6c29] border-[#fc6c29] text-white" : "border-gray-300 bg-white"}`}
                                          >
                                            {sel && <CheckCircle size={14} />}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <p className="font-bold text-sm text-[#1b1c19] truncate">
                                              {f.name}
                                            </p>
                                            <p className="text-xs text-[#707a6f]">
                                              {f.neighborhood ||
                                                f.location ||
                                                ""}
                                            </p>
                                          </div>
                                          {sel && (
                                            <span className="text-[10px] font-black text-[#fc6c29] uppercase shrink-0">
                                              Adicionada
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Filtros de Estado e Cidade */}
                              <div className="flex gap-4">
                                <div className="flex-1 space-y-2">
                                  <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                    Estado
                                  </label>
                                  <select
                                    value={selectedStateFilter}
                                    onChange={(e) => {
                                      setSelectedStateFilter(e.target.value);
                                      setSelectedCityFilter("");
                                    }}
                                    className="w-full bg-white rounded-[16px] px-5 py-4 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19] shadow-sm cursor-pointer"
                                  >
                                    <option value="">Selecione o Estado</option>
                                    {statesList.map((s) => (
                                      <option key={s} value={s}>
                                        {s}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex-1 space-y-2">
                                  <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                                    Cidade
                                  </label>
                                  <select
                                    value={selectedCityFilter}
                                    onChange={(e) =>
                                      setSelectedCityFilter(e.target.value)
                                    }
                                    disabled={!selectedStateFilter}
                                    className={`w-full bg-white rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none transition-all font-bold text-sm shadow-sm ${!selectedStateFilter ? "opacity-50 cursor-not-allowed text-gray-400" : "focus:border-[#fc6c29]/50 text-[#1b1c19] cursor-pointer"}`}
                                  >
                                    <option value="">Selecione a Cidade</option>
                                    {citiesList.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              {/* Feiras na Cidade Selecionada */}
                              {selectedCityFilter &&
                                visibleFairs.length > 0 && (
                                  <div className="animate-in fade-in duration-300">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-[#707a6f] mb-2 ml-1">
                                      Feiras em {selectedCityFilter} (
                                      {selectedStateFilter})
                                    </p>
                                    <div className="bg-white border border-[#efeee9] rounded-[16px] overflow-hidden divide-y divide-[#f5f4ef]">
                                      {visibleFairs.map((f) => {
                                        const sel = selectedFairIds.includes(
                                          f.id,
                                        );
                                        return (
                                          <button
                                            key={f.id}
                                            onClick={() =>
                                              !sel && handleAddFair(f.id)
                                            }
                                            disabled={sel}
                                            className={`w-full flex items-center gap-3 px-5 py-3 text-left transition-colors ${sel ? "bg-orange-50/60 cursor-default" : "hover:bg-[#fbfaf5]"}`}
                                          >
                                            <div
                                              className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${sel ? "bg-[#fc6c29] border-[#fc6c29] text-white" : "border-gray-300 bg-white"}`}
                                            >
                                              {sel && <CheckCircle size={14} />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                              <p className="font-bold text-sm text-[#1b1c19] truncate">
                                                {f.name}
                                              </p>
                                              {f.neighborhood && (
                                                <p className="text-xs text-[#707a6f]">
                                                  {f.neighborhood}
                                                </p>
                                              )}
                                            </div>
                                            {sel && (
                                              <span className="text-[10px] font-black text-[#fc6c29] uppercase shrink-0">
                                                Adicionada
                                              </span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                              {selectedCityFilter &&
                                visibleFairs.length === 0 && (
                                  <div className="text-center py-6 text-gray-500 text-sm animate-in fade-in">
                                    Nenhuma feira encontrada nesta cidade.
                                  </div>
                                )}
                            </div>
                          );
                        })()
                      )}

                      {selectedFairIds.length > 0 && (
                        <div className="mt-8 space-y-2">
                          <h5 className="font-bold text-xs text-[#707a6f] uppercase tracking-widest mb-3">
                            Feiras Vinculadas ({selectedFairIds.length})
                          </h5>
                          {selectedFairIds.map((id) => {
                            const fair = fairs.find((f) => f.id === id);
                            if (!fair) return null;
                            return (
                              <div
                                key={id}
                                className="bg-orange-50 border border-orange-200 px-4 py-3 rounded-[14px] flex items-center gap-3"
                              >
                                <MapPin
                                  size={16}
                                  className="text-[#fc6c29] shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="font-black text-sm text-[#1b1c19] truncate">
                                    {fair.name}
                                  </p>
                                  <p className="text-xs text-[#707a6f]">
                                    {fair.city}
                                    {fair.state ? ` · ${fair.state}` : ""}
                                  </p>
                                </div>
                                <button
                                  onClick={() => handleRemoveFair(id)}
                                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ETAPA 3 */}
              {step === 3 && (
                <div className="animate-in fade-in slide-in-from-right-8 duration-500 max-w-5xl mx-auto h-full flex flex-col">
                  <div className="mb-8">
                    <h4 className="text-2xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans']">
                      Adicione seus Produtos
                    </h4>
                    <p className="text-[#707a6f] font-medium mt-2">
                      Coloque os produtos que você vende nesta barraca. Você
                      poderá gerenciar os detalhes complexos depois.
                    </p>
                  </div>

                  {/* Formulário de Inserção Rápida */}
                  <div className="bg-white p-6 rounded-[24px] border border-[#efeee9] shadow-sm mb-6 flex flex-col gap-4 transition-all overflow-visible">
                    <div className="flex flex-col md:flex-row md:items-end gap-4 relative z-50">
                      <div className="shrink-0 flex flex-col items-center md:items-start space-y-2 w-full md:w-auto">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1 w-full text-center md:text-left">
                          Foto
                        </label>
                        <div className="w-[46px] h-[46px] bg-[#fbfaf5] border border-[#efeee9] rounded-[16px] flex items-center justify-center overflow-hidden">
                          {newProdImageUrl ? (
                            <img
                              src={newProdImageUrl}
                              alt="Preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon size={18} className="text-gray-300" />
                          )}
                        </div>
                      </div>

                      <div className="w-full md:flex-1 space-y-2 relative">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                          Nome do Produto
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={newProdName}
                            onChange={(e) => setNewProdName(e.target.value)}
                            placeholder="Ex: Tomate Carmem"
                            className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                          />
                          {isSearchingProducts && (
                            <div className="absolute right-4 top-1/2 -translate-y-1/2">
                              <Loader2
                                size={16}
                                className="animate-spin text-gray-400"
                              />
                            </div>
                          )}
                        </div>
                        {productSuggestions.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-60 overflow-y-auto z-[60] animate-in fade-in slide-in-from-top-2">
                            {productSuggestions.map((s, i) => (
                              <div
                                key={i}
                                className="flex items-center gap-3 p-3 hover:bg-orange-50 cursor-pointer border-b border-gray-50 last:border-0"
                                onClick={() => handleSelectSuggestion(s)}
                              >
                                {s.image_url ? (
                                  <div className="relative shrink-0">
                                    <img
                                      src={s.image_url}
                                      alt={s.title}
                                      className="w-10 h-10 object-cover rounded-lg bg-gray-100 border border-gray-200"
                                    />
                                    <span className="absolute -bottom-0.5 -right-0.5 text-[6px] font-black bg-black/60 text-white px-0.5 rounded leading-none">
                                      ilustrativa
                                    </span>
                                  </div>
                                ) : (
                                  <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                                    <ImageIcon size={16} />
                                  </div>
                                )}
                                <div>
                                  <h6 className="font-bold text-sm text-[#1b1c19]">
                                    {s.title}
                                  </h6>
                                  <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                                    Unidade típica: {s.unit}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {!newProdIsVariable && (
                        <div className="w-full md:w-40 space-y-2 animate-in fade-in">
                          <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                            Unidade Base
                          </label>
                          <select
                            value={newProdUnit}
                            onChange={(e) => setNewProdUnit(e.target.value)}
                            className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                          >
                            {globalUnits.map((u) => (
                              <option key={u.id} value={u.abbreviation}>
                                {u.name} ({u.abbreviation})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {!newProdIsVariable && (
                        <div className="w-full md:w-32 space-y-2 animate-in fade-in">
                          <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                            Preço
                          </label>
                          <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">
                              R$
                            </span>
                            <input
                              type="number"
                              value={newProdPrice}
                              onChange={(e) => setNewProdPrice(e.target.value)}
                              placeholder="0.00"
                              className="w-full bg-[#fbfaf5] rounded-[16px] pl-10 pr-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                        </div>
                      )}

                      <div className="mb-0 w-full md:w-auto">
                        <label
                          className={`flex items-center justify-center md:justify-start gap-2 cursor-pointer px-4 py-3 h-[46px] rounded-[16px] border transition-colors ${newProdIsVariable ? "bg-orange-100 border-orange-300" : "bg-orange-50 border-orange-100 hover:bg-orange-100"}`}
                        >
                          <input
                            type="checkbox"
                            checked={newProdIsVariable}
                            onChange={(e) => {
                              setNewProdIsVariable(e.target.checked);
                              if (e.target.checked) setNewProdPrice("");
                            }}
                            className="w-4 h-4 accent-orange-500 rounded"
                          />
                          <span className="text-xs font-bold text-orange-800">
                            Produto Variável?
                          </span>
                        </label>
                      </div>

                      {!newProdIsVariable && (
                        <button
                          onClick={addWizardProduct}
                          disabled={
                            !newProdName.trim() ||
                            (!newProdIsVariable && !newProdPrice)
                          }
                          className="bg-[#125d30] text-white w-full md:w-[46px] h-[46px] flex items-center justify-center rounded-[16px] hover:bg-[#0e4724] transition-colors disabled:opacity-50 shrink-0"
                          title="Adicionar à lista"
                        >
                          <Plus size={20} />
                          <span className="md:hidden font-bold ml-2">Adicionar Produto</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label
                        className={`w-full p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${newProdIsService ? "border-purple-500 bg-purple-50" : "border-gray-100 bg-white hover:border-purple-200"}`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={newProdIsService}
                          onChange={(e) => setNewProdIsService(e.target.checked)}
                        />
                        <div
                          className={`p-2 rounded-lg ${newProdIsService ? "bg-purple-600 text-white" : "bg-gray-100 text-gray-400"}`}
                        >
                          <Wrench size={16} />
                        </div>
                        <div>
                          <p
                            className={`text-xs font-black ${newProdIsService ? "text-purple-800" : "text-gray-900"}`}
                          >
                            É um Serviço (não um produto físico)
                          </p>
                          <p className="text-[9px] font-bold text-gray-400 uppercase">
                            Sem estoque, ex: montagem de cesta, entrega especial
                          </p>
                        </div>
                      </label>
                    </div>

                    {!newProdIsService && (
                      <>
                        <div className="flex flex-col md:flex-row gap-4">
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Estoque Inicial (Opcional)
                            </label>
                            <input
                              type="number"
                              value={newProdStock}
                              onChange={(e) => setNewProdStock(e.target.value)}
                              placeholder="Ex: 10"
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Alerta WhatsApp Qtd. (&lt;=)
                            </label>
                            <input
                              type="number"
                              value={newProdThreshold}
                              onChange={(e) => setNewProdThreshold(e.target.value)}
                              placeholder="Ex: 2"
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                            />
                          </div>
                        </div>

                        <div className="flex gap-4">
                          <label
                            className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${newProdOrganic ? "border-green-600 bg-green-50" : "border-gray-100 bg-white hover:border-green-200"}`}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={newProdOrganic}
                              onChange={(e) => setNewProdOrganic(e.target.checked)}
                            />
                            <div
                              className={`p-2 rounded-lg ${newProdOrganic ? "bg-green-600 text-white" : "bg-gray-100 text-gray-400"}`}
                            >
                              <CheckCircle size={16} />
                            </div>
                            <div>
                              <p
                                className={`text-xs font-black ${newProdOrganic ? "text-green-800" : "text-gray-900"}`}
                              >
                                Orgânico
                              </p>
                              <p className="text-[9px] font-bold text-gray-400 uppercase">
                                Certificado
                              </p>
                            </div>
                          </label>

                          <label
                            className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${newProdFresh ? "border-orange-500 bg-orange-50" : "border-gray-100 bg-white hover:border-orange-200"}`}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={newProdFresh}
                              onChange={(e) => setNewProdFresh(e.target.checked)}
                            />
                            <div
                              className={`p-2 rounded-lg ${newProdFresh ? "bg-orange-500 text-white" : "bg-gray-100 text-gray-400"}`}
                            >
                              <Clock size={16} />
                            </div>
                            <div>
                              <p
                                className={`text-xs font-black ${newProdFresh ? "text-orange-800" : "text-gray-900"}`}
                              >
                                Frescor Diário
                              </p>
                              <p className="text-[9px] font-bold text-gray-400 uppercase">
                                Colheita Dia
                              </p>
                            </div>
                          </label>
                        </div>
                      </>
                    )}

                    {/* Variações Dinâmicas */}
                    {newProdIsVariable && (
                      <div className="w-full mt-2 bg-orange-50/50 p-5 rounded-[20px] border border-orange-200 flex flex-col gap-4 animate-in slide-in-from-top-2">
                        {/* Produto Selecionado - Header */}
                        {newProdName && (
                          <div className="flex items-center gap-4 bg-white p-4 rounded-[16px] border border-orange-200 shadow-sm">
                            {newProdImageUrl ? (
                              <div className="relative shrink-0">
                                <img
                                  src={newProdImageUrl}
                                  alt={newProdName}
                                  className="w-16 h-16 object-cover rounded-xl border border-orange-100"
                                />
                                <span className="absolute bottom-0 left-0 right-0 text-center text-[7px] font-black bg-black/50 text-white py-0.5 rounded-b-xl leading-none">
                                  ilustrativa
                                </span>
                              </div>
                            ) : (
                              <div className="w-16 h-16 bg-orange-50 rounded-xl flex items-center justify-center text-orange-300 shrink-0 border border-orange-100">
                                <ImageIcon size={28} />
                              </div>
                            )}
                            <div>
                              <p className="text-[10px] font-black uppercase tracking-widest text-orange-400 mb-0.5">
                                Produto Selecionado
                              </p>
                              <h6 className="font-black text-[#1b1c19] text-lg leading-tight">
                                {newProdName}
                              </h6>
                              <p className="text-[10px] font-black uppercase tracking-wider text-orange-600 mt-1">
                                Unidade típica: {newProdUnit}
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="flex justify-between items-center">
                          <h6 className="font-bold text-sm text-orange-800 flex items-center gap-2">
                            <Plus size={16} /> Adicionar Variações (ex: 12
                            unidades = R$ 10,00)
                          </h6>
                        </div>

                        <div className="flex flex-col gap-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                Descrição do Pack/Tamanho (Opcional)
                              </label>
                              <input
                                type="text"
                                value={newVariationName}
                                onChange={(e) =>
                                  setNewVariationName(e.target.value)
                                }
                                placeholder="Ex: Grande, Pack 6 un"
                                className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                Quantidade no Pack
                              </label>
                              <input
                                type="number"
                                value={newVariationAmount}
                                onChange={(e) =>
                                  setNewVariationAmount(e.target.value)
                                }
                                placeholder="Ex: 12"
                                className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                Unidade de Medida
                              </label>
                              <select
                                value={newVariationUnit || newProdUnit}
                                onChange={(e) =>
                                  setNewVariationUnit(e.target.value)
                                }
                                className="w-full bg-white rounded-xl px-3 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                              >
                                {globalUnits.map((u) => (
                                  <option key={u.id} value={u.abbreviation}>
                                    {u.abbreviation}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                Preço (R$)
                              </label>
                              <input
                                type="number"
                                value={newVariationPrice}
                                onChange={(e) =>
                                  setNewVariationPrice(e.target.value)
                                }
                                placeholder="0.00"
                                className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                              />
                            </div>
                          </div>
                          <button
                            onClick={addVariation}
                            disabled={!newVariationAmount || !newVariationPrice}
                            className="bg-orange-500 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-600 transition-colors shadow-md disabled:opacity-50 self-end"
                          >
                            + Inserir
                          </button>
                        </div>

                        {newProdVariations.length > 0 && (
                          <div className="mt-2 space-y-2">
                            {newProdVariations.map((v) => (
                              <div
                                key={v.tempId}
                                className="flex justify-between items-center bg-white px-4 py-3 rounded-xl border border-orange-100 text-sm font-bold shadow-sm"
                              >
                                <span className="text-[#1b1c19]">
                                  {v.name && (
                                    <span className="text-orange-600 mr-2">
                                      {v.name} -
                                    </span>
                                  )}
                                  {v.amount} {v.unit || newProdUnit}
                                </span>
                                <div className="flex items-center gap-4">
                                  <span className="text-green-700">
                                    R$ {parseFloat(v.price).toFixed(2)}
                                  </span>
                                  <button
                                    onClick={() => removeVariation(v.tempId)}
                                    className="text-gray-400 hover:text-red-500 transition-colors"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={addWizardProduct}
                          disabled={newProdVariations.length === 0}
                          className="w-full mt-2 bg-[#125d30] text-white py-3 rounded-[16px] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#0e4724] transition-colors shadow-md disabled:opacity-50"
                        >
                          <CheckCircle size={18} />{" "}
                          {newProdVariations.length === 0
                            ? "Adicione uma variação acima para Salvar"
                            : "Finalizar Produto Variável e Adicionar à Lista"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lista de Produtos Inseridos */}
                  <div className="flex-1 bg-white rounded-[24px] border border-[#efeee9] overflow-hidden flex flex-col shadow-sm min-h-[250px]">
                    <div className="p-4 bg-gray-50 border-b border-[#efeee9] flex justify-between items-center">
                      <h5 className="font-bold text-[#1b1c19] text-sm flex items-center gap-2">
                        <Package size={16} /> Produtos na Barraca
                      </h5>
                      <span className="text-xs font-bold text-white bg-green-600 px-3 py-1 rounded-full">
                        {wizardProducts.length} itens principais
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {wizardProducts.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 p-8 text-center">
                          <Package size={48} className="mb-4 text-gray-200" />
                          <p className="font-medium text-lg">
                            A barraca ainda está vazia.
                          </p>
                          <p className="text-sm">
                            Adicione os produtos no formulário acima.
                          </p>
                        </div>
                      ) : (
                        wizardProducts.map((prod) => (
                          <div
                            key={prod.tempId}
                            className="flex items-center justify-between p-4 bg-white border border-[#efeee9] rounded-[16px] hover:border-orange-200 transition-colors"
                          >
                            <div className="flex items-start gap-4">
                              {prod.imageUrl ? (
                                <div className="relative shrink-0">
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.title}
                                    className="w-12 h-12 object-cover rounded-xl border border-gray-100"
                                  />
                                  <span className="absolute -bottom-1 -right-1 text-[7px] font-black bg-black/60 text-white px-1 py-0.5 rounded leading-none">
                                    ilustrativa
                                  </span>
                                </div>
                              ) : (
                                <div className="relative shrink-0">
                                  <img
                                    src="https://images.unsplash.com/photo-1542838132-92c53300491e?w=100&q=80"
                                    alt="Sem foto"
                                    className="w-12 h-12 object-cover rounded-xl border border-gray-100 opacity-50 grayscale"
                                  />
                                  <span className="absolute -bottom-1 -right-1 text-[7px] font-black bg-black/60 text-white px-1 py-0.5 rounded leading-none">
                                    sem foto
                                  </span>
                                </div>
                              )}
                              <div>
                                <h6 className="font-bold text-[#1b1c19] text-base">
                                  {prod.title}
                                </h6>
                                {prod.is_variable ? (
                                  <div className="mt-2 space-y-1">
                                    <span className="text-xs font-bold text-orange-500 bg-orange-50 px-2 py-1 rounded-md mb-1 inline-block">
                                      Múltiplas Variações
                                    </span>
                                    {prod.variations.map((v) => (
                                      <p
                                        key={v.tempId}
                                        className="text-xs font-medium text-[#707a6f]"
                                      >
                                        - {v.amount} {prod.unit} por{" "}
                                        <span className="font-bold text-green-700">
                                          R$ {parseFloat(v.price).toFixed(2)}
                                        </span>
                                      </p>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-sm font-medium text-[#707a6f] mt-1">
                                    <span className="font-bold text-green-700">
                                      R$ {parseFloat(prod.price).toFixed(2)}
                                    </span>{" "}
                                    por {prod.unit}
                                  </p>
                                )}

                                <div className="flex flex-wrap gap-2 mt-2">
                                  {prod.is_service && (
                                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                                      <Wrench size={10} /> Serviço
                                    </span>
                                  )}
                                  {parseInt(prod.stock) > 0 && (
                                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                                      Estoque: {prod.stock}
                                    </span>
                                  )}
                                  {prod.organic && (
                                    <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                                      <CheckCircle size={10} /> Orgânico
                                    </span>
                                  )}
                                  {prod.fresh && (
                                    <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-md flex items-center gap-1">
                                      <Clock size={10} /> Frescor Diário
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="flex gap-2 self-start">
                              <button
                                onClick={() => editWizardProduct(prod.tempId)}
                                className="text-gray-400 hover:text-blue-500 p-3 bg-gray-50 rounded-xl hover:bg-blue-50 transition-colors"
                                title="Editar Produto"
                              >
                                <Edit2 size={18} />
                              </button>
                              <button
                                onClick={() => removeWizardProduct(prod.tempId)}
                                className="text-gray-400 hover:text-red-500 p-3 bg-gray-50 rounded-xl hover:bg-red-50 transition-colors"
                                title="Excluir"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer / Ações */}
            <div className="flex-none px-5 sm:px-10 py-4 sm:py-6 border-t border-[#efeee9] bg-white rounded-b-[24px] sm:rounded-b-[32px] flex justify-between items-center z-10 gap-3">
              {step > 1 ? (
                <button
                  onClick={() => setStep(step - 1)}
                  className="px-4 sm:px-6 py-3 sm:py-4 rounded-2xl font-bold text-sm bg-[#f0f0e8] text-[#707a6f] hover:bg-gray-200 transition-colors flex items-center gap-2 shrink-0"
                >
                  <ArrowLeft size={18} /> Voltar
                </button>
              ) : (
                <div></div> // Placeholder
              )}

              <div className="flex gap-4 min-w-0">
                {step < 3 ? (
                  <button
                    disabled={step === 1 && !posName.trim()}
                    onClick={() => setStep(step + 1)}
                    className="px-5 sm:px-8 py-3 sm:py-4 rounded-2xl font-black text-sm bg-[#1b1c19] text-white hover:bg-black transition-colors flex items-center gap-2 disabled:opacity-50 shrink-0"
                  >
                    Próxima Etapa <ArrowRight size={18} />
                  </button>
                ) : (
                  <button
                    disabled={saving}
                    onClick={handleSaveWizard}
                    className="px-5 sm:px-8 py-3 sm:py-4 rounded-2xl font-black text-xs sm:text-sm bg-[#fc6c29] text-white hover:bg-[#e0561b] transition-colors flex items-center gap-2 shadow-lg shadow-orange-900/20 disabled:opacity-50 sm:min-w-[200px] justify-center shrink-0"
                  >
                    {saving ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : null}
                    {saving ? "Concluindo..." : "Salvar Tudo e Publicar"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GERENCIAR PONTO DE VENDA */}
      {isManageModalOpen && managingPoint && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm font-['Be_Vietnam_Pro']"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100vw",
            height: "100vh",
          }}
        >
          <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[92vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl animate-in zoom-in-95 duration-300 relative flex flex-col overflow-hidden">
            <div className="flex-none px-5 sm:px-10 pt-6 sm:pt-10 pb-4 border-b border-[#efeee9] bg-white relative z-10">
              <button
                onClick={closeManageModal}
                className="absolute top-4 right-4 sm:top-8 sm:right-8 text-gray-400 hover:text-gray-600 bg-gray-100 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors"
              >
                <X size={24} />
              </button>
              <h3 className="text-xl sm:text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight mb-2 pr-10">
                {managingPoint.name}
              </h3>
              <p className="text-sm sm:text-base text-[#707a6f] font-medium mb-4 sm:mb-6">
                Gerencie as informações e os produtos deste ponto de venda.
              </p>

              <div className="flex gap-2 sm:gap-4 border-b border-gray-100 overflow-x-auto">
                <button
                  onClick={() => setManageActiveTab("produtos")}
                  className={`px-3 sm:px-6 py-3 sm:py-4 font-bold text-xs sm:text-sm whitespace-nowrap transition-colors border-b-2 ${manageActiveTab === "produtos" ? "border-[#fc6c29] text-[#fc6c29]" : "border-transparent text-gray-500 hover:text-gray-700"}`}
                >
                  Produtos em Estoque
                </button>
                <button
                  onClick={() => setManageActiveTab("identidade")}
                  className={`px-3 sm:px-6 py-3 sm:py-4 font-bold text-xs sm:text-sm whitespace-nowrap transition-colors border-b-2 ${manageActiveTab === "identidade" ? "border-[#fc6c29] text-[#fc6c29]" : "border-transparent text-gray-500 hover:text-gray-700"}`}
                >
                  Identidade e Configurações
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-10 bg-[#fbfaf5]/30 flex">
              {manageActiveTab === "produtos" && (
                <div className="w-full flex flex-col lg:flex-row gap-6 lg:gap-8">
                  {/* Lado Esquerdo: Formulário Adicionar */}
                  <div className={`w-full lg:w-[450px] shrink-0 space-y-6 ${isMobileFormVisible ? "block" : "hidden lg:block"}`}>
                    <div className="flex items-center justify-between">
                      <h4 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans']">
                        {editingProductId
                          ? "Editar Produto"
                          : "Adicionar Produto"}
                      </h4>
                      <button
                        onClick={() => {
                          setIsMobileFormVisible(false);
                          if (editingProductId) {
                            setEditingProductId(null);
                            setNewProdName("");
                            setNewProdPrice("");
                            setNewProdStock("");
                            setNewProdThreshold("");
                          }
                        }}
                        className="lg:hidden bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1"
                      >
                        <ArrowLeft size={16} /> Voltar
                      </button>
                    </div>
                    <div className="bg-white p-6 rounded-[24px] border border-[#efeee9] shadow-sm flex flex-col gap-4">
                      <div className="shrink-0 flex flex-col space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                          Foto do Produto
                        </label>
                        <div className="w-full h-[60px] bg-[#fbfaf5] border border-[#efeee9] rounded-[16px] flex items-center gap-3 px-4 overflow-hidden">
                          {newProdImageUrl ? (
                            <img
                              src={newProdImageUrl}
                              alt="Preview"
                              className="w-10 h-10 object-cover rounded-lg"
                            />
                          ) : (
                            <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                              <ImageIcon size={18} className="text-gray-300" />
                            </div>
                          )}
                          <span className="font-medium text-sm text-[#bfc9bd]">
                            {newProdImageUrl
                              ? "Imagem do catálogo"
                              : "Selecione um produto para ver a foto"}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 relative">
                        <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                          Nome
                        </label>
                        <input
                          type="text"
                          value={newProdName}
                          onChange={(e) => setNewProdName(e.target.value)}
                          placeholder="Ex: Tomate Carmem"
                          className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                        />
                        {productSuggestions.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-60 overflow-y-auto z-[60]">
                            {productSuggestions.map((s, i) => (
                              <div
                                key={i}
                                className="flex items-center gap-3 p-3 hover:bg-orange-50 cursor-pointer"
                                onClick={() => handleSelectSuggestion(s)}
                              >
                                <h6 className="font-bold text-sm">{s.title}</h6>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-4 items-end">
                        {!newProdIsVariable && (
                          <div className="flex-1 space-y-2 animate-in fade-in">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Unidade
                            </label>
                            <select
                              value={newProdUnit}
                              onChange={(e) => setNewProdUnit(e.target.value)}
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm"
                            >
                              {globalUnits.map((u) => (
                                <option key={u.id} value={u.abbreviation}>
                                  {u.abbreviation}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {!newProdIsVariable && (
                          <div className="flex-1 space-y-2 animate-in fade-in">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Preço (R$)
                            </label>
                            <input
                              type="number"
                              value={newProdPrice}
                              onChange={(e) => setNewProdPrice(e.target.value)}
                              placeholder="0.00"
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm"
                            />
                          </div>
                        )}
                        <div className="mb-0 h-[46px] flex items-center shrink-0">
                          <label
                            className={`flex items-center gap-2 cursor-pointer px-4 py-3 h-full rounded-[16px] border transition-colors ${newProdIsVariable ? "bg-orange-100 border-orange-300" : "bg-orange-50 border-orange-100 hover:bg-orange-100"}`}
                          >
                            <input
                              type="checkbox"
                              checked={newProdIsVariable}
                              onChange={(e) => {
                                setNewProdIsVariable(e.target.checked);
                                if (e.target.checked) setNewProdPrice("");
                              }}
                              className="w-4 h-4 accent-orange-500 rounded"
                            />
                            <span className="text-xs font-bold text-orange-800">
                              Variável?
                            </span>
                          </label>
                        </div>
                      </div>

                      {!newProdIsService && (
                        <div className="flex gap-4">
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Estoque
                            </label>
                            <input
                              type="number"
                              value={newProdStock}
                              onChange={(e) => setNewProdStock(e.target.value)}
                              placeholder="0"
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm"
                            />
                          </div>
                          <div className="flex-1 space-y-2">
                            <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                              Avisar em (&lt;=)
                            </label>
                            <input
                              type="number"
                              value={newProdThreshold}
                              onChange={(e) =>
                                setNewProdThreshold(e.target.value)
                              }
                              placeholder="2"
                              className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm"
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <label
                          className={`flex-1 p-2 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-center gap-2 ${newProdIsService ? "border-purple-500 bg-purple-50 text-purple-700" : "border-gray-100 bg-gray-50 hover:bg-gray-100 text-gray-500"}`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={newProdIsService}
                            onChange={(e) =>
                              setNewProdIsService(e.target.checked)
                            }
                          />
                          <Wrench size={14} />{" "}
                          <span className="text-xs font-bold">Serviço</span>
                        </label>
                        {!newProdIsService && (
                          <>
                            <label
                              className={`flex-1 p-2 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-center gap-2 ${newProdOrganic ? "border-green-600 bg-green-50 text-green-700" : "border-gray-100 bg-gray-50 hover:bg-gray-100 text-gray-500"}`}
                            >
                              <input
                                type="checkbox"
                                className="hidden"
                                checked={newProdOrganic}
                                onChange={(e) =>
                                  setNewProdOrganic(e.target.checked)
                                }
                              />
                              <CheckCircle size={14} />{" "}
                              <span className="text-xs font-bold">Orgânico</span>
                            </label>
                            <label
                              className={`flex-1 p-2 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-center gap-2 ${newProdFresh ? "border-orange-500 bg-orange-50 text-orange-600" : "border-gray-100 bg-gray-50 hover:bg-gray-100 text-gray-500"}`}
                            >
                              <input
                                type="checkbox"
                                className="hidden"
                                checked={newProdFresh}
                                onChange={(e) => setNewProdFresh(e.target.checked)}
                              />
                              <Clock size={14} />{" "}
                              <span className="text-xs font-bold">Frescor</span>
                            </label>
                          </>
                        )}
                        <label
                          className={`flex-1 p-2 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-center gap-2 ${newProdIsActive ? "border-blue-600 bg-blue-50 text-blue-700" : "border-red-500 bg-red-50 text-red-600"}`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={newProdIsActive}
                            onChange={(e) =>
                              setNewProdIsActive(e.target.checked)
                            }
                          />
                          {newProdIsActive ? (
                            <Eye size={14} />
                          ) : (
                            <EyeOff size={14} />
                          )}
                          <span className="text-xs font-bold">
                            {newProdIsActive ? "Visível" : "Oculto"}
                          </span>
                        </label>
                      </div>

                      {newProdIsVariable && (
                        <div className="w-full mt-2 bg-orange-50/50 p-5 rounded-[20px] border border-orange-200 flex flex-col gap-4 animate-in slide-in-from-top-2">
                          <h6 className="font-bold text-sm text-orange-800 flex items-center gap-2">
                            <Plus size={16} /> Adicionar Variações (ex: Pequeno
                            - 100g = R$ 5,00)
                          </h6>

                          <div className="flex flex-col gap-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                  Opção / Tamanho
                                </label>
                                <input
                                  type="text"
                                  value={newVariationName}
                                  onChange={(e) =>
                                    setNewVariationName(e.target.value)
                                  }
                                  placeholder="Ex: Pequeno, Médio..."
                                  className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                  Qtd.
                                </label>
                                <input
                                  type="number"
                                  value={newVariationAmount}
                                  onChange={(e) =>
                                    setNewVariationAmount(e.target.value)
                                  }
                                  placeholder="Ex: 12"
                                  className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                  Unidade
                                </label>
                                <select
                                  value={newVariationUnit || newProdUnit}
                                  onChange={(e) =>
                                    setNewVariationUnit(e.target.value)
                                  }
                                  className="w-full bg-white rounded-xl px-3 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                                >
                                  {globalUnits.map((u) => (
                                    <option key={u.id} value={u.abbreviation}>
                                      {u.abbreviation}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">
                                  Preço (R$)
                                </label>
                                <input
                                  type="number"
                                  value={newVariationPrice}
                                  onChange={(e) =>
                                    setNewVariationPrice(e.target.value)
                                  }
                                  placeholder="0.00"
                                  className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                                />
                              </div>
                            </div>
                            <button
                              onClick={addVariation}
                              disabled={
                                !newVariationAmount || !newVariationPrice
                              }
                              className="bg-orange-500 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-600 transition-colors shadow-md disabled:opacity-50 self-end"
                            >
                              + Inserir
                            </button>
                          </div>

                          {newProdVariations.length > 0 && (
                            <div className="mt-2 space-y-2">
                              {newProdVariations.map((v) => (
                                <div
                                  key={v.tempId}
                                  className="flex justify-between items-center bg-white px-4 py-3 rounded-xl border border-orange-100 text-sm font-bold shadow-sm"
                                >
                                  <span className="text-[#1b1c19]">
                                    {v.name && (
                                      <span className="text-orange-600 mr-2">
                                        {v.name} -
                                      </span>
                                    )}
                                    {v.amount} {v.unit || newProdUnit}
                                  </span>
                                  <div className="flex items-center gap-4">
                                    <span className="text-green-700">
                                      R$ {parseFloat(v.price).toFixed(2)}
                                    </span>
                                    <button
                                      onClick={() => removeVariation(v.tempId)}
                                      className="text-gray-400 hover:text-red-500 transition-colors"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        onClick={handleQuickAddProduct}
                        disabled={
                          isSavingProduct ||
                          !newProdName.trim() ||
                          (newProdIsVariable && newProdVariations.length === 0)
                        }
                        className="w-full bg-[#fc6c29] text-white rounded-xl py-3.5 font-bold hover:bg-[#e0561b] transition-colors flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
                      >
                        {isSavingProduct ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <Plus size={18} />
                        )}
                        {editingProductId
                          ? "Salvar Alterações"
                          : newProdIsVariable && newProdVariations.length === 0
                            ? "Adicione Variações"
                            : "Adicionar ao Estoque"}
                      </button>
                      {editingProductId && (
                        <button
                          onClick={() => {
                            setEditingProductId(null);
                            setNewProdName("");
                            setNewProdPrice("");
                            setNewProdStock("");
                            setNewProdThreshold("");
                          }}
                          className="w-full bg-gray-100 text-gray-600 rounded-xl py-3 font-bold hover:bg-gray-200 transition-colors mt-2"
                        >
                          Cancelar Edição
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lado Direito: Lista de Produtos */}
                  <div className={`flex-1 space-y-6 flex flex-col ${isMobileFormVisible ? "hidden lg:flex" : "flex"}`}>
                    <div className="flex items-center justify-between">
                      <h4 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2 text-base sm:text-xl">
                        <Package size={20} className="hidden sm:block" /> Inventário ({managingProducts.length})
                      </h4>
                      <button
                        onClick={() => setIsMobileFormVisible(true)}
                        className="lg:hidden bg-[#fc6c29] text-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-[#e0561b]"
                      >
                        <Plus size={16} /> Adicionar
                      </button>
                    </div>

                    <div className="bg-white flex-1 rounded-[24px] border border-[#efeee9] shadow-sm overflow-hidden flex flex-col">
                      <div className="overflow-y-auto p-4 space-y-2 flex-1">
                        {managingProducts.length === 0 ? (
                          <div className="text-center py-12 text-gray-400">
                            <Package
                              size={48}
                              className="mx-auto mb-4 opacity-50"
                            />
                            <p className="font-bold">
                              Nenhum produto em estoque.
                            </p>
                          </div>
                        ) : (
                          managingProducts.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between p-4 border border-gray-100 rounded-[16px] hover:border-orange-200 transition-colors group"
                            >
                              <div className="flex items-center gap-4">
                                <div
                                  className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border border-gray-200 transition-all ${p.is_active === false ? "opacity-40 grayscale bg-gray-50" : "bg-gray-100"}`}
                                >
                                  {p.image_url ? (
                                    <img
                                      src={p.image_url}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon
                                      size={20}
                                      className="text-gray-400"
                                    />
                                  )}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h6
                                      className={`font-black ${p.is_active === false ? "text-gray-400 line-through" : "text-[#1b1c19]"}`}
                                    >
                                      {p.title}
                                    </h6>
                                    {p.is_active === false && (
                                      <span className="bg-gray-100 text-gray-500 text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                                        Oculto
                                      </span>
                                    )}
                                    {p.unit === "serviço" && (
                                      <span className="bg-purple-50 text-purple-700 text-[9px] font-black uppercase px-2 py-0.5 rounded-full flex items-center gap-1">
                                        <Wrench size={9} /> Serviço
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-col gap-1 mt-1">
                                    {p.is_variable &&
                                    p.variations &&
                                    p.variations.length > 0 ? (
                                      <div className="space-y-1">
                                        <span className="text-xs font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md inline-block mb-1">
                                          {p.variations.length} Opções/Variações
                                        </span>
                                        {p.variations
                                          .slice(0, 2)
                                          .map((v: any) => (
                                            <p
                                              key={v.tempId}
                                              className="text-[10px] font-medium text-gray-500"
                                            >
                                              - {v.name ? v.name + " - " : ""}
                                              {v.amount} {v.unit || p.unit} por{" "}
                                              <strong className="text-green-700">
                                                R${" "}
                                                {parseFloat(v.price).toFixed(2)}
                                              </strong>
                                            </p>
                                          ))}
                                        {p.variations.length > 2 && (
                                          <p className="text-[10px] text-gray-400">
                                            e mais {p.variations.length - 2}{" "}
                                            opções...
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-3">
                                        <span className="text-xs font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded-md">
                                          R$ {parseFloat(p.price).toFixed(2)} /{" "}
                                          {p.unit}
                                        </span>
                                        <span
                                          className={`text-xs font-bold px-2 py-0.5 rounded-md ${p.stock > (p.low_stock_threshold || 0) ? "bg-blue-50 text-blue-700" : p.stock === 0 ? "bg-red-50 text-red-600" : "bg-orange-50 text-orange-600"}`}
                                        >
                                          Estoque: {p.stock}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity items-center">
                                {/* Promo/Destaque badges */}
                                {p.is_featured && (
                                  <Star
                                    size={13}
                                    className="text-amber-500 fill-amber-500 shrink-0"
                                  />
                                )}
                                {p.is_on_promotion && (
                                  <Tag
                                    size={13}
                                    className="text-[#fc6c29] shrink-0"
                                  />
                                )}
                                <button
                                  onClick={() => openPromoModal(p)}
                                  className={`p-2 rounded-lg transition-colors ${p.is_featured || p.is_on_promotion ? "text-amber-500 bg-amber-50 hover:bg-amber-100" : "text-gray-400 hover:text-amber-500 bg-gray-50 hover:bg-amber-50"}`}
                                  title="Destaque / Promoção"
                                >
                                  <Percent size={15} />
                                </button>
                                <button
                                  onClick={() =>
                                    handleToggleProductVisibility(
                                      p.id,
                                      p.is_active,
                                    )
                                  }
                                  className={`p-2 rounded-lg transition-colors ${p.is_active !== false ? "text-blue-500 hover:bg-blue-100 bg-blue-50" : "text-gray-400 hover:bg-gray-200 bg-gray-100"}`}
                                  title={
                                    p.is_active !== false
                                      ? "Ocultar Produto"
                                      : "Tornar Visível"
                                  }
                                >
                                  {p.is_active !== false ? (
                                    <Eye size={16} />
                                  ) : (
                                    <EyeOff size={16} />
                                  )}
                                </button>
                                <button
                                  onClick={() => handleEditManageProduct(p)}
                                  className="p-2 text-gray-400 hover:text-blue-600 bg-gray-50 rounded-lg transition-colors"
                                  title="Editar"
                                >
                                  <Edit2 size={16} />
                                </button>
                                <button
                                  onClick={() =>
                                    handleDeleteManageProduct(p.id)
                                  }
                                  className="p-2 text-gray-400 hover:text-red-600 bg-gray-50 rounded-lg transition-colors"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {manageActiveTab === "identidade" && (
                <div className="max-w-3xl mx-auto w-full pt-8 space-y-6">
                  <div className="bg-white p-8 rounded-[24px] border border-[#efeee9] shadow-sm flex flex-col gap-6">
                    <h4 className="text-xl font-black text-[#1b1c19]">
                      Identidade Visual
                    </h4>
                    <div className="space-y-2 relative">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                        Nome da Loja/Banca
                      </label>
                      <input
                        type="text"
                        value={editPosName}
                        onChange={(e) => setEditPosName(e.target.value)}
                        className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                        Capa da Loja (Banner)
                      </label>
                      <div className="w-full h-[150px] bg-[#fbfaf5] border-2 border-dashed border-gray-200 rounded-[20px] overflow-hidden flex flex-col items-center justify-center cursor-pointer hover:bg-orange-50 transition-colors relative group">
                        <input
                          type="file"
                          accept="image/*"
                          className="absolute inset-0 opacity-0 cursor-pointer z-10"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () =>
                                setEditPosBannerUrl(reader.result as string);
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                        {editPosBannerUrl ? (
                          <img
                            src={editPosBannerUrl}
                            alt="Capa"
                            className="w-full h-full object-cover group-hover:opacity-70 transition-opacity"
                          />
                        ) : (
                          <>
                            <ImageIcon
                              size={32}
                              className="text-gray-300 mb-2"
                            />
                            <p className="text-sm font-bold text-gray-500">
                              Clique para enviar uma foto (1200x400)
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {managingPoint?.type === "barraca" && (
                      <div className="space-y-4 mt-4">
                        <h4 className="text-xl font-black text-[#1b1c19]">
                          Feiras Participantes
                        </h4>
                        {loadingFairs ? (
                          <p className="text-sm font-bold text-gray-400">
                            Carregando feiras...
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-2">
                            {fairs.map((fair) => (
                              <label
                                key={fair.id}
                                className={`flex items-start gap-3 p-4 rounded-[16px] border cursor-pointer transition-all ${editPosSelectedFairs.includes(fair.id) ? "border-orange-500 bg-orange-50" : "border-[#efeee9] bg-white hover:border-orange-200"}`}
                              >
                                <input
                                  type="checkbox"
                                  className="mt-1 accent-orange-500"
                                  checked={editPosSelectedFairs.includes(
                                    fair.id,
                                  )}
                                  onChange={(e) => {
                                    if (e.target.checked)
                                      setEditPosSelectedFairs([
                                        ...editPosSelectedFairs,
                                        fair.id,
                                      ]);
                                    else
                                      setEditPosSelectedFairs(
                                        editPosSelectedFairs.filter(
                                          (id) => id !== fair.id,
                                        ),
                                      );
                                  }}
                                />
                                <div>
                                  <h6 className="font-bold text-sm text-[#1b1c19]">
                                    {fair.name}
                                  </h6>
                                  <p className="text-[11px] font-medium text-gray-500 mt-0.5">
                                    {fair.neighborhood}, {fair.city}
                                  </p>
                                </div>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      onClick={handleSaveIdentity}
                      disabled={isSavingIdentity}
                      className="w-full mt-4 bg-[#fc6c29] text-white rounded-xl py-4 font-black text-sm hover:bg-[#e0561b] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isSavingIdentity ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <CheckCircle size={18} />
                      )}
                      {isSavingIdentity
                        ? "Salvando..."
                        : "Salvar Configurações da Loja"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .pos-container {
          padding: 30px;
        }
        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 40px;
        }
        .add-btn {
          background: #fc6c29;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 14px;
          font-weight: 800;
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .add-btn:hover {
          background: #e0561b;
        }
        .stats-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          margin-bottom: 40px;
        }
        .stat-card {
          background: white;
          padding: 24px;
          border-radius: 20px;
          border: 1px solid #efeee9;
          display: flex;
          align-items: center;
          gap: 20px;
        }
        .stat-icon {
          width: 56px;
          height: 56px;
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .stat-icon.sales {
          background: #fff0eb;
          color: #fc6c29;
        }
        .stat-icon.visitors {
          background: #eff6ff;
          color: #3b82f6;
        }
        .stat-card .label {
          font-size: 13px;
          color: #707a6f;
          text-transform: uppercase;
          font-weight: 800;
        }
        .points-list {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
          gap: 24px;
        }
        .point-card {
          background: white;
          padding: 24px;
          border-radius: 24px;
          border: 1px solid #efeee9;
          transition: transform 0.2s;
        }
        .point-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);
          border-color: #e5e5e5;
        }
        .point-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 20px;
        }
        .point-main-info {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .status-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
        }
        .menu-btn {
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .point-details {
          margin-bottom: 24px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .detail {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 14px;
          color: #707a6f;
        }
        .point-performance {
          background: #fbfaf5;
          padding: 16px;
          border-radius: 16px;
          display: flex;
          justify-content: space-around;
          margin-bottom: 24px;
          border: 1px solid #efeee9;
        }
        .perf-item {
          text-align: center;
        }
        .perf-label {
          display: block;
          font-size: 11px;
          color: #707a6f;
          text-transform: uppercase;
          margin-bottom: 4px;
          font-weight: 800;
        }
        .perf-value {
          font-weight: 800;
          color: #1b1c19;
        }
        .point-actions {
          display: flex;
          gap: 12px;
        }
        .point-actions button {
          flex: 1;
          padding: 12px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
        }
        .edit-btn {
          background: white;
          border: 1px solid #efeee9;
          color: #707a6f;
        }
        .edit-btn:hover {
          background: #fbfaf5;
        }

        @media (max-width: 640px) {
          .pos-container {
            padding: 16px;
          }
          .page-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 16px;
            margin-bottom: 28px;
          }
          .add-btn {
            width: 100%;
            justify-content: center;
          }
          .stats-row {
            grid-template-columns: 1fr;
            gap: 16px;
            margin-bottom: 28px;
          }
          .points-list {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* ══ MODAL: Destaque & Promoção ══════════════════════════════════════ */}
      {promoProduct && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/60 backdrop-blur-sm font-['Be_Vietnam_Pro']">
          <div
            className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[90vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300 relative"
          >
            {/* Header */}
            <div className="px-5 sm:px-8 pt-5 sm:pt-8 pb-4 sm:pb-5 border-b border-[#efeee9] flex-shrink-0">
              <button
                onClick={() => setPromoProduct(null)}
                className="absolute top-4 right-4 sm:top-5 sm:right-5 w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition-colors z-10"
              >
                <X size={20} />
              </button>
              <div className="flex items-center gap-4 pr-10">
                {promoProduct.image_url ? (
                  <img
                    src={promoProduct.image_url}
                    alt=""
                    className="w-14 h-14 rounded-xl object-cover border border-gray-100"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center">
                    <Package size={24} className="text-gray-400" />
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-black text-[#1b1c19] leading-tight">
                    {promoProduct.title}
                  </h3>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Preço atual:{" "}
                    <strong className="text-green-700">
                      R$ {parseFloat(promoProduct.price || 0).toFixed(2)}
                    </strong>
                    {promoProduct.unit && (
                      <span className="text-gray-400">
                        {" "}
                        / {promoProduct.unit}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 px-5 sm:px-8 py-5 sm:py-6 space-y-6">
              {/* Em Destaque */}
              <div
                className={`flex items-center justify-between p-4 rounded-[20px] border-2 cursor-pointer transition-all ${promoIsFeatured ? "border-amber-400 bg-amber-50" : "border-gray-200 bg-gray-50 hover:border-amber-200"}`}
                onClick={() => setPromoIsFeatured((v) => !v)}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center ${promoIsFeatured ? "bg-amber-400 text-white" : "bg-white text-gray-400 border border-gray-200"}`}
                  >
                    <Star size={20} fill={promoIsFeatured ? "white" : "none"} />
                  </div>
                  <div>
                    <p
                      className={`font-black text-sm ${promoIsFeatured ? "text-amber-800" : "text-gray-700"}`}
                    >
                      Em Destaque
                    </p>
                    <p className="text-[11px] text-gray-500">
                      Aparece no topo da sua vitrine
                    </p>
                  </div>
                </div>
                <div
                  className={`w-12 h-6 rounded-full transition-colors relative ${promoIsFeatured ? "bg-amber-400" : "bg-gray-300"}`}
                >
                  <div
                    className={`w-5 h-5 bg-white rounded-full absolute top-0.5 shadow-sm transition-transform ${promoIsFeatured ? "translate-x-6" : "translate-x-0.5"}`}
                  />
                </div>
              </div>

              {/* Promoção */}
              <div className="space-y-4">
                <div
                  className={`flex items-center justify-between p-4 rounded-[20px] border-2 cursor-pointer transition-all ${promoIsActive ? "border-[#fc6c29] bg-orange-50" : "border-gray-200 bg-gray-50 hover:border-orange-200"}`}
                  onClick={() => setPromoIsActive((v) => !v)}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center ${promoIsActive ? "bg-[#fc6c29] text-white" : "bg-white text-gray-400 border border-gray-200"}`}
                    >
                      <Tag size={20} />
                    </div>
                    <div>
                      <p
                        className={`font-black text-sm ${promoIsActive ? "text-orange-800" : "text-gray-700"}`}
                      >
                        Promoção Ativa
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Exibe preço promocional na vitrine
                      </p>
                    </div>
                  </div>
                  <div
                    className={`w-12 h-6 rounded-full transition-colors relative ${promoIsActive ? "bg-[#fc6c29]" : "bg-gray-300"}`}
                  >
                    <div
                      className={`w-5 h-5 bg-white rounded-full absolute top-0.5 shadow-sm transition-transform ${promoIsActive ? "translate-x-6" : "translate-x-0.5"}`}
                    />
                  </div>
                </div>

                {promoIsActive && (
                  <div className="space-y-4 animate-in slide-in-from-top-2 duration-200">
                    {/* Label */}
                    <div>
                      <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 block mb-1.5">
                        Rótulo da Promoção
                      </label>
                      <input
                        type="text"
                        value={promoLabel}
                        onChange={(e) => setPromoLabel(e.target.value)}
                        placeholder="Ex: Promoção da Semana, Oferta Especial..."
                        className="w-full bg-[#fbfaf5] rounded-[14px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm"
                      />
                    </div>

                    {/* Price */}
                    <div>
                      <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 block mb-1.5">
                        Preço Promocional (R$)
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          value={promoPrice}
                          onChange={(e) => setPromoPrice(e.target.value)}
                          placeholder="Ex: 9.90"
                          className="flex-1 bg-[#fbfaf5] rounded-[14px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-lg text-green-700"
                        />
                        {discountPct > 0 && (
                          <div className="bg-[#fc6c29] text-white px-3 py-2 rounded-xl font-black text-sm whitespace-nowrap flex items-center gap-1">
                            <Percent size={13} /> -{discountPct}%
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Schedule */}
                    <div className="pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-2 mb-3">
                        <Bell size={14} className="text-[#fc6c29]" />
                        <span className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                          Agendar Período (Opcional)
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">
                            Início
                          </label>
                          <input
                            type="date"
                            value={promoStart}
                            onChange={(e) => setPromoStart(e.target.value)}
                            className="w-full bg-[#fbfaf5] rounded-[14px] px-4 py-2.5 border border-[#efeee9] outline-none font-bold text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-gray-400 block mb-1">
                            Fim
                          </label>
                          <input
                            type="date"
                            value={promoEnd}
                            onChange={(e) => setPromoEnd(e.target.value)}
                            min={promoStart}
                            className="w-full bg-[#fbfaf5] rounded-[14px] px-4 py-2.5 border border-[#efeee9] outline-none font-bold text-sm"
                          />
                        </div>
                      </div>
                      {promoStart && promoEnd && (
                        <p className="text-[11px] text-[#fc6c29] font-bold mt-2 flex items-center gap-1">
                          <Calendar size={11} /> Válida de{" "}
                          {new Date(promoStart + "T12:00").toLocaleDateString(
                            "pt-BR",
                          )}{" "}
                          até{" "}
                          {new Date(promoEnd + "T12:00").toLocaleDateString(
                            "pt-BR",
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-8 py-5 border-t border-[#efeee9] flex justify-between items-center flex-shrink-0">
              <button
                onClick={() => setPromoProduct(null)}
                className="px-6 py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-2xl transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={savePromo}
                disabled={savingPromo}
                className="px-8 py-3 bg-[#fc6c29] text-white rounded-2xl font-black hover:bg-orange-600 transition-colors disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-orange-900/20"
              >
                {savingPromo ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <CheckCircle size={16} />
                )}
                {savingPromo ? "Salvando..." : "Salvar Configurações"}
              </button>
            </div>
          </div>
        </div>
      )}

      {venderPosId && (
        <VenderModal
          posId={venderPosId}
          posName={venderPosName}
          onClose={() => setVenderPosId(null)}
        />
      )}
    </div>
  );
}
