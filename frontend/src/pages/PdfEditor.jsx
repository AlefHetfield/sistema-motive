import { useState, useRef, useEffect } from 'react';

// pdf-lib é pesado; só baixamos quando o usuário realmente processa um PDF.
const loadPdfDocument = () => import('pdf-lib').then(module => module.PDFDocument);
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
    DragOverlay,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    useSortable,
    rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FileText, XCircle, Trash2, Save, Loader2, FileInput, Move, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmModal from '../components/ConfirmModal';
import Band, { BandTitle } from '../components/ui/Band';
import Button from '../components/ui/Button';
import { EmptyState } from '../components/ui/FeedbackState';

// Componente para cada página do PDF com preview
function SortablePageItem({ page, id, index, onRemove, isLoading }) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
        zIndex: isDragging ? 1000 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`group relative overflow-hidden rounded-lg border bg-white transition-colors ${isDragging ? 'border-primary' : 'border-slate-200 hover:border-primary'}`}
        >
            {/* Badge de número da página */}
            <div className="absolute left-2 top-2 z-10 rounded-md bg-primary px-2 py-1 text-xs font-semibold tabular-nums text-[#fff]">
                {index + 1}
            </div>

            {/* Botão de remover */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove(id);
                }}
                type="button"
                className="absolute right-2 top-2 z-10 rounded-md bg-red-600 p-1.5 text-[#fff] transition-opacity hover:bg-red-700 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 lg:opacity-0 lg:group-hover:opacity-100"
                title="Remover página"
                aria-label={`Remover página ${index + 1}`}
            >
                <XCircle size={16} />
            </button>

            {/* Handle de arrastar */}
            <div
                {...attributes}
                {...listeners}
                className="absolute inset-0 cursor-grab active:cursor-grabbing z-[5]"
            >
                <div className="absolute bottom-2 right-2 rounded-md bg-slate-900/80 p-2 text-[#fff] opacity-0 group-hover:opacity-100 transition-opacity">
                    <Move size={16} />
                </div>
            </div>

            {/* Preview da página */}
            <div data-theme-surface="paper" className="aspect-[1/1.414] bg-white flex items-center justify-center relative overflow-hidden">
                {isLoading ? (
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                        <Loader2 size={32} className="animate-spin" />
                        <span className="text-xs">Carregando...</span>
                    </div>
                ) : page.fileUrl ? (
                    page.isImage ? (
                        <img
                            src={page.fileUrl}
                            alt={`Preview ${page.fileName}`}
                            className="w-full h-full object-contain"
                            style={{ 
                                filter: 'contrast(1.05) brightness(1.02)'
                            }}
                        />
                    ) : (
                        <div className="w-full h-full relative bg-white">
                            <iframe
                                src={`${page.fileUrl}#page=${page.pageNumber}&toolbar=0&navpanes=0&scrollbar=0&view=FitH&zoom=150`}
                                className="w-full h-full border-0 pointer-events-none"
                                title={`Preview página ${index + 1}`}
                                style={{ 
                                    transform: 'scale(1.1)', 
                                    transformOrigin: 'center center',
                                    filter: 'contrast(1.05) brightness(1.02)'
                                }}
                            />
                        </div>
                    )
                ) : (
                    <div className="flex flex-col items-center gap-3 text-gray-400">
                        <FileText size={48} className="text-gray-300" />
                        <span className="text-xs font-medium">PDF</span>
                    </div>
                )}
            </div>

            {/* Info do arquivo */}
            <div className="border-t border-slate-100 px-3 py-2">
                <p className="text-xs font-medium text-gray-700 truncate" title={page.fileName}>
                    {page.fileName}
                </p>
                <p className="text-xs text-gray-500">Página {page.pageNumber}</p>
            </div>
        </div>
    );
}

const PdfEditor = () => {
    const [pages, setPages] = useState([]); // Array de páginas individuais com preview
    const [isMerging, setIsMerging] = useState(false);
    const [isLoadingPages, setIsLoadingPages] = useState(false);
    const [activeId, setActiveId] = useState(null);
    const [successMessage, setSuccessMessage] = useState('');
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const fileInputRef = useRef(null);
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8, // Distância mínima para iniciar o drag (evita cliques acidentais)
            },
        })
    );

    const handleFileChange = async (event) => {
        const selectedFiles = Array.from(event.target.files);
        if (selectedFiles.length === 0) return;

        setIsLoadingPages(true);
        const newPages = [];

        try {
            for (const file of selectedFiles) {
                const fileType = file.type;
                const isImage = fileType === 'image/jpeg' || fileType === 'image/jpg' || file.name.toLowerCase().match(/\.(jpg|jpeg)$/);

                if (isImage) {
                    // Processar imagem JPG
                    const fileUrl = URL.createObjectURL(file);
                    const pageId = `${file.name}-image-${Date.now()}-${Math.random()}`;
                    
                    newPages.push({
                        id: pageId,
                        file: file,
                        fileUrl: fileUrl,
                        fileName: file.name,
                        pageNumber: 1,
                        totalPages: 1,
                        isLoading: false,
                        isImage: true,
                    });
                } else {
                    // Processar PDF
                    const PDFDocument = await loadPdfDocument();
                    const arrayBuffer = await file.arrayBuffer();
                    const pdfDoc = await PDFDocument.load(arrayBuffer);
                    const pageCount = pdfDoc.getPageCount();

                    // Criar URL do blob para preview
                    const fileUrl = URL.createObjectURL(file);

                    // Criar entrada para cada página
                    for (let i = 0; i < pageCount; i++) {
                        const pageId = `${file.name}-page-${i + 1}-${Date.now()}-${Math.random()}`;
                        newPages.push({
                            id: pageId,
                            file: file,
                            fileUrl: fileUrl,
                            fileName: file.name,
                            pageNumber: i + 1,
                            totalPages: pageCount,
                            isLoading: false,
                            isImage: false,
                        });
                    }
                }
            }

            setPages(current => [...current, ...newPages]);
        } catch (error) {
            console.error('Erro ao processar arquivos:', error);
            toast.error('Erro ao processar os arquivos. Verifique se são válidos.');
        } finally {
            setIsLoadingPages(false);
            event.target.value = null;
        }
    };

    const handleRemovePage = (idToRemove) => {
        setPages(current => current.filter(p => p.id !== idToRemove));
    };

    const handleClearAll = () => {
        setShowClearConfirm(true);
    };

    const clearAllPages = () => {
        setPages([]);
        setSuccessMessage('');
        toast.success('Todas as páginas foram removidas.');
    };

    const handleMergePdfs = async () => {
        if (pages.length < 1) {
            toast.warning('Adicione ao menos uma página antes de gerar o PDF.');
            return;
        }

        setIsMerging(true);
        setSuccessMessage('');

        try {
            const PDFDocument = await loadPdfDocument();
            const mergedPdf = await PDFDocument.create();

            // Agrupar páginas por arquivo para otimizar
            const fileCache = new Map();

            for (const pageData of pages) {
                if (pageData.isImage) {
                    // Processar imagem JPG
                    const arrayBuffer = await pageData.file.arrayBuffer();
                    const imageBytes = new Uint8Array(arrayBuffer);
                    
                    // Embed a imagem no PDF
                    const image = await mergedPdf.embedJpg(imageBytes);
                    
                    // Criar página com dimensões da imagem
                    const page = mergedPdf.addPage([image.width, image.height]);
                    
                    // Desenhar a imagem na página
                    page.drawImage(image, {
                        x: 0,
                        y: 0,
                        width: image.width,
                        height: image.height,
                    });
                } else {
                    // Processar PDF
                    let sourcePdf;
                    if (fileCache.has(pageData.file)) {
                        sourcePdf = fileCache.get(pageData.file);
                    } else {
                        const arrayBuffer = await pageData.file.arrayBuffer();
                        sourcePdf = await PDFDocument.load(arrayBuffer);
                        fileCache.set(pageData.file, sourcePdf);
                    }

                    // Copiar apenas a página específica
                    const [copiedPage] = await mergedPdf.copyPages(sourcePdf, [pageData.pageNumber - 1]);
                    mergedPdf.addPage(copiedPage);
                }
            }

            const pdfBytes = await mergedPdf.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `documento-unificado-${Date.now()}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            setSuccessMessage(`PDF gerado com sucesso! ${pages.length} página${pages.length > 1 ? 's' : ''} combinada${pages.length > 1 ? 's' : ''}.`);
            setTimeout(() => setSuccessMessage(''), 5000);
        } catch (error) {
            console.error("Erro ao juntar os arquivos:", error);
            toast.error('Ocorreu um erro ao gerar o PDF. Verifique se todos os arquivos são válidos.');
        } finally {
            setIsMerging(false);
        }
    };

    const handleDragStart = (event) => {
        setActiveId(event.active.id);
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        
        setActiveId(null);

        if (over && active.id !== over.id) {
            setPages((items) => {
                const oldIndex = items.findIndex(item => item.id === active.id);
                const newIndex = items.findIndex(item => item.id === over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    const handleDragCancel = () => {
        setActiveId(null);
    };

    // Limpar mensagem de sucesso quando páginas mudarem
    useEffect(() => {
        if (successMessage && pages.length === 0) {
            setSuccessMessage('');
        }
    }, [pages.length, successMessage]);

    const activePage = activeId ? pages.find(p => p.id === activeId) : null;

    return (
        <div id="pdf-editor-view">
            <input
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,image/jpeg"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                disabled={isLoadingPages || isMerging}
            />
            <Band
                tabs={<BandTitle title="Editor de PDF" description="Edite e prepare documentos em PDF para os seus processos." />}
                actions={(
                    <>
                        <Button variant={pages.length ? 'bandSoft' : 'band'} className="max-lg:my-0.5 max-lg:min-w-0 max-lg:flex-1 max-lg:px-2" onClick={() => fileInputRef.current?.click()} disabled={isMerging} loading={isLoadingPages} loadingLabel="Processando...">
                            <FileInput size={18} aria-hidden="true" /><span>Adicionar<span className="max-sm:sr-only"> PDFs/Imagens</span></span>
                        </Button>
                        <Button variant="bandSoft" onClick={handleClearAll} disabled={pages.length === 0 || isMerging || isLoadingPages} aria-label="Limpar Tudo" title="Limpar Tudo" className="max-lg:px-3">
                            <Trash2 size={18} aria-hidden="true" /><span className="max-lg:hidden">Limpar Tudo</span>
                        </Button>
                        <Button variant="band" className="max-lg:min-w-0 max-lg:flex-1 max-lg:px-2" onClick={handleMergePdfs} disabled={pages.length === 0 || isLoadingPages} loading={isMerging} loadingLabel="Gerando...">
                            <Save size={18} aria-hidden="true" />Salvar PDF
                        </Button>
                    </>
                )}
            />
            <div className="mx-auto max-w-[1600px] space-y-4 px-3 pb-6 pt-3 lg:px-7 lg:pb-7 lg:pt-4 compact:px-4 compact:pt-3">
            {/* Mensagem de sucesso */}
            {successMessage && (
                <div role="status" className="flex items-center gap-3 rounded-lg bg-emerald-50 px-4 py-3.5 text-emerald-800">
                    <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
                    <p className="text-sm font-medium">{successMessage}</p>
                </div>
            )}

            {/* Grid de páginas com drag and drop */}
            <div className="min-h-[320px] rounded-xl bg-white p-4 sm:min-h-[400px] sm:p-6">
                {pages.length === 0 && !isLoadingPages ? (
                    <div className="flex h-[320px] items-center justify-center sm:h-[400px]">
                        <EmptyState
                            icon={FileText}
                            title="Nenhum arquivo carregado"
                            description="Adicione PDFs ou imagens JPG e arraste as páginas para combinar e reorganizar."
                            action={<Button onClick={() => fileInputRef.current?.click()}><FileInput size={18} aria-hidden="true" />Adicionar PDFs/Imagens</Button>}
                        />
                    </div>
                ) : (
                    <>
                        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h2 className="text-lg font-semibold text-slate-900 font-wide">Arraste para reordenar</h2>
                            {pages.length > 0 && (
                                <p className="text-sm tabular-nums text-slate-600">
                                    Total: {pages.length} página{pages.length !== 1 ? 's' : ''}
                                </p>
                            )}
                        </div>

                        <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            onDragStart={handleDragStart}
                            onDragEnd={handleDragEnd}
                            onDragCancel={handleDragCancel}
                            measuring={{
                                droppable: {
                                    strategy: 'always',
                                }
                            }}
                        >
                            <SortableContext items={pages.map(p => p.id)} strategy={rectSortingStrategy}>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 auto-rows-max">
                                    {pages.map((page, index) => (
                                        <SortablePageItem
                                            key={page.id}
                                            id={page.id}
                                            page={page}
                                            index={index}
                                            onRemove={handleRemovePage}
                                            isLoading={page.isLoading}
                                        />
                                    ))}
                                </div>
                            </SortableContext>

                            {/* Overlay durante o arrasto - centralizado no cursor */}
                            <DragOverlay 
                                dropAnimation={null}
                                style={{ 
                                    cursor: 'grabbing',
                                }}
                            >
                                {activePage ? (
                                    <div 
                                        className="relative overflow-hidden rounded-lg border-2 border-primary bg-white shadow-xl" 
                                        style={{ 
                                            width: '160px',
                                            transform: 'translate(-50%, -50%)',
                                            pointerEvents: 'none'
                                        }}
                                    >
                                        {/* Badge de número */}
                                        <div className="absolute left-2 top-2 z-10 rounded-md bg-primary px-2 py-1 text-xs font-semibold tabular-nums text-[#fff]">
                                            {activePage.pageNumber}
                                        </div>
                                        
                                        {/* Preview */}
                                        <div data-theme-surface="paper" className="aspect-[1/1.414] bg-white flex items-center justify-center relative overflow-hidden">
                                            {activePage.fileUrl ? (
                                                activePage.isImage ? (
                                                    <img
                                                        src={activePage.fileUrl}
                                                        alt={`Preview arrastando`}
                                                        className="w-full h-full object-contain"
                                                        style={{ 
                                                            filter: 'contrast(1.05) brightness(1.02)'
                                                        }}
                                                    />
                                                ) : (
                                                    <div className="w-full h-full relative bg-white">
                                                        <iframe
                                                            src={`${activePage.fileUrl}#page=${activePage.pageNumber}&toolbar=0&navpanes=0&scrollbar=0&view=FitH&zoom=150`}
                                                            className="w-full h-full border-0 pointer-events-none"
                                                            title={`Preview arrastando`}
                                                            style={{ 
                                                                transform: 'scale(1.1)', 
                                                                transformOrigin: 'center center',
                                                                filter: 'contrast(1.05) brightness(1.02)'
                                                            }}
                                                        />
                                                    </div>
                                                )
                                            ) : (
                                                <div className="flex flex-col items-center gap-2 text-primary">
                                                    <FileText size={36} />
                                                    <span className="text-xs font-semibold">Página {activePage.pageNumber}</span>
                                                </div>
                                            )}
                                        </div>
                                        
                                        {/* Info do arquivo */}
                                        <div className="p-2 border-t border-gray-100 bg-primary/5">
                                            <p className="text-xs font-medium text-gray-700 truncate text-center">
                                                Pág. {activePage.pageNumber}
                                            </p>
                                        </div>
                                    </div>
                                ) : null}
                            </DragOverlay>
                        </DndContext>
                    </>
                )}
            </div>

            {/* Dica de uso */}
            {pages.length > 1 && (
                <p className="px-1 text-sm leading-6 text-slate-600">
                    Arraste as páginas para reorganizá-las antes de gerar o PDF final. Você pode remover páginas individuais clicando no ícone vermelho.
                </p>
            )}
            </div>

            <ConfirmModal
                isOpen={showClearConfirm}
                onClose={() => setShowClearConfirm(false)}
                onConfirm={clearAllPages}
                title="Remover todas as páginas?"
                message={`Os ${pages.length} arquivo(s) adicionados serão removidos do editor.`}
                confirmText="Limpar editor"
                confirmColor="red"
                warning="Você precisará adicionar os arquivos novamente para continuar."
            />
        </div>
    );
};

export default PdfEditor;
