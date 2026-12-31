import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import usePropertyListingRefresh from './usePropertyListingRefresh';
import { createProperty, deleteProperty, fetchProperties, setPropertyFavorite, updateProperty } from '../services/api';

// Os imóveis e o que se faz com eles: carregar, favoritar, salvar, excluir e atualizar pelos anúncios do site.
export default function usePropertyCatalog() {
  const [properties, setProperties] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [favoritePending, setFavoritePending] = useState(() => new Set());

  const loadProperties = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await fetchProperties();
      setProperties(Array.isArray(data) ? data : []);
    } catch (error) {
      setLoadError(error.message || 'Não foi possível carregar os imóveis.');
    } finally {
      setIsLoading(false);
    }
  }, []);
  useEffect(() => { loadProperties(); }, [loadProperties]);

  const applyListingUpdates = useCallback(refreshed => {
    const byId = new Map(refreshed.map(property => [property.id, property]));
    setProperties(current => current.map(property => byId.get(property.id) || property));
  }, []);
  const settleListingRefresh = useCallback(async (job, notify) => {
    try {
      const data = await fetchProperties();
      if (Array.isArray(data)) setProperties(data);
      if (notify && job.status === 'completed') toast.success(job.failed.length ? 'Atualização concluída. Alguns imóveis precisam de revisão.' : 'Atualização dos imóveis concluída.');
    } catch {
      // A atualização fica guardada no servidor: ao abrir a página de novo, a lista volta certa.
    }
  }, []);
  const listingRefresh = usePropertyListingRefresh({ onUpdated: applyListingUpdates, onSettled: settleListingRefresh });

  // Devolvem o imóvel salvo (ou true, na exclusão); em caso de erro avisam e devolvem null.
  const saveProperty = async (editing, form) => {
    setIsSaving(true);
    try {
      const saved = editing ? await updateProperty(editing.id, form) : await createProperty(form);
      setProperties(current => editing ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current]);
      return saved;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setIsSaving(false);
    }
  };
  const removeProperty = async property => {
    setIsDeleting(true);
    try {
      await deleteProperty(property.id);
      setProperties(current => current.filter(item => item.id !== property.id));
      return true;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setIsDeleting(false);
    }
  };

  // A estrela muda na hora e volta atrás se o servidor recusar.
  const changeFavorite = async property => {
    if (favoritePending.has(property.id)) return;
    const isFavorite = !property.isFavorite;
    const replace = change => setProperties(current => current.map(item => item.id === property.id ? change(item) : item));
    setFavoritePending(current => new Set(current).add(property.id));
    replace(item => ({ ...item, isFavorite }));
    try {
      const saved = await setPropertyFavorite(property.id, isFavorite);
      replace(() => saved);
      toast.success(isFavorite ? 'Imóvel adicionado aos favoritos.' : 'Imóvel removido dos favoritos.');
    } catch (error) {
      replace(item => ({ ...item, isFavorite: property.isFavorite }));
      toast.error(error.message);
    } finally {
      setFavoritePending(current => {
        const next = new Set(current);
        next.delete(property.id);
        return next;
      });
    }
  };
  // Mesma função em todo render, para o memo dos cartões valer.
  const changeFavoriteRef = useRef(changeFavorite);
  useLayoutEffect(() => { changeFavoriteRef.current = changeFavorite; });
  const toggleFavorite = useCallback(property => changeFavoriteRef.current(property), []);

  return { properties, isLoading, loadError, loadProperties, isSaving, saveProperty, isDeleting, removeProperty, favoritePending, toggleFavorite, listingRefresh };
}
