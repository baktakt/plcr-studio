"use client";

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { maskDimensionsSupported, maskWorkingSize } from "@/lib/maskDimensions";
import { MASKED_EDIT_SIZE, MAX_PRODUCT_REFERENCES } from "@/lib/imageModels";
import GenerationSettingsSummary from "./GenerationSettingsSummary";
import { canvasToJpegDataUrl, REQUEST_IMAGE_BUDGET, toJpegDataUrl } from "@/lib/clientImages";

export interface MaskedEditInput {
  image: string;
  mask: string;
  productImages?: string[];
}

export interface ProductReference {
  id: string;
  url: string;
  name?: string;
}

interface MaskedEditDialogProps {
  sourceUrl: string;
  products?: ProductReference[];
  /** Start with the products selected, e.g. when editing the environment image. */
  preselectProducts?: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onSubmit: (prompt: string, input: MaskedEditInput) => void;
}

// Product photos keep enough detail for labels and logos without bloating the request.
const REFERENCE_MAX_SIDE = 2048;
// The base photo gets most of the request; product references share what is left.
const BASE_IMAGE_BUDGET = 2_400_000;

export default function MaskedEditDialog({
  sourceUrl,
  products = [],
  preselectProducts = false,
  isGenerating,
  onClose,
  onSubmit,
}: MaskedEditDialogProps) {
  const [selectedProducts, setSelectedProducts] = useState<string[]>(() =>
    preselectProducts ? products.slice(0, MAX_PRODUCT_REFERENCES).map((product) => product.id) : []);
  const [isPreparing, setIsPreparing] = useState(false);
  const placingProduct = selectedProducts.length > 0;
  const busy = isGenerating || isPreparing;
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<"edit" | "protect">("edit");
  const [erasing, setErasing] = useState(false);
  const [brushSize, setBrushSize] = useState(24);
  const [hasMarks, setHasMarks] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const sourceCanvas = useRef<HTMLCanvasElement>(null);
  const maskCanvas = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const source = new Image();
    source.onload = () => setImage(source);
    source.onerror = () => setError("Could not load the selected image.");
    source.src = sourceUrl;
    return () => {
      source.onload = null;
      source.onerror = null;
    };
  }, [sourceUrl]);

  const size = image && maskWorkingSize(image.naturalWidth, image.naturalHeight);
  const canEdit = size && maskDimensionsSupported(size.width, size.height);

  useEffect(() => {
    const canvas = sourceCanvas.current;
    if (canvas && image) canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  }, [image]);

  function paint(event: PointerEvent<HTMLCanvasElement>, starting: boolean) {
    const canvas = event.currentTarget;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const previous = lastPoint.current;

    if (!context || busy) return;
    if (starting) {
      if (event.button !== 0 || previous) return;
      canvas.setPointerCapture(event.pointerId);
      setError("");
    } else if (previous?.pointerId !== event.pointerId) {
      return;
    }

    const bounds = canvas.getBoundingClientRect();
    const scale = canvas.width / bounds.width;
    const x = (event.clientX - bounds.left) * scale;
    const y = (event.clientY - bounds.top) * (canvas.height / bounds.height);
    const diameter = brushSize * scale;

    context.save();
    context.globalCompositeOperation = erasing ? "destination-out" : "source-over";
    context.fillStyle = context.strokeStyle = "#2563eb";
    context.beginPath();
    if (previous) {
      context.lineCap = "round";
      context.lineWidth = diameter;
      context.moveTo(previous.x, previous.y);
      context.lineTo(x, y);
      context.stroke();
    } else {
      context.arc(x, y, diameter / 2, 0, 2 * Math.PI);
      context.fill();
    }
    context.restore();
    lastPoint.current = { pointerId: event.pointerId, x, y };
    if (!erasing) setHasMarks(true);
  }

  function stopPainting(event: PointerEvent<HTMLCanvasElement>) {
    if (lastPoint.current?.pointerId === event.pointerId) lastPoint.current = null;
  }

  function clearMask() {
    const canvas = maskCanvas.current;
    if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setHasMarks(false);
    setError("");
  }

  async function importMask(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !image) return;

    const url = URL.createObjectURL(file);
    try {
      if (file.type !== "image/png") throw new Error("Choose a PNG mask.");
      const imported = new Image();
      imported.src = url;
      await imported.decode();

      const canvas = maskCanvas.current;
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !context) return;

      const matchesOriginal = imported.naturalWidth === image.naturalWidth
        && imported.naturalHeight === image.naturalHeight;
      const matchesWorking = imported.naturalWidth === canvas.width && imported.naturalHeight === canvas.height;
      if (!matchesOriginal && !matchesWorking) {
        throw new Error("The mask must match the source image or its working size.");
      }

      const raster = document.createElement("canvas");
      raster.width = canvas.width;
      raster.height = canvas.height;
      const rasterContext = raster.getContext("2d");
      if (!rasterContext) throw new Error("Could not read the PNG mask.");

      rasterContext.imageSmoothingEnabled = false;
      rasterContext.drawImage(imported, 0, 0, raster.width, raster.height);
      const selection = rasterContext.getImageData(0, 0, raster.width, raster.height);
      let hasEditablePixels = false;
      for (let offset = 0; offset < selection.data.length; offset += 4) {
        const brightness = selection.data[offset] + selection.data[offset + 1] + selection.data[offset + 2];
        const editable = selection.data[offset + 3] >= 128 && brightness > 3 * 127;
        selection.data[offset] = 37;
        selection.data[offset + 1] = 99;
        selection.data[offset + 2] = 235;
        selection.data[offset + 3] = editable ? 255 : 0;
        hasEditablePixels ||= editable;
      }
      if (!hasEditablePixels) throw new Error("The mask has no white editable area.");

      context.putImageData(selection, 0, 0);
      setMode("edit");
      setErasing(false);
      setHasMarks(true);
      setError("");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not read the PNG mask.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function toggleProduct(id: string) {
    setError("");
    setSelectedProducts((selected) => {
      if (selected.includes(id)) return selected.filter((selectedId) => selectedId !== id);
      if (selected.length >= MAX_PRODUCT_REFERENCES) {
        setError(`Choose at most ${MAX_PRODUCT_REFERENCES} product images.`);
        return selected;
      }
      return [...selected, id];
    });
  }

  async function submit() {
    const source = sourceCanvas.current;
    const overlay = maskCanvas.current;
    const overlayContext = overlay?.getContext("2d", { willReadFrequently: true });
    if (!source || !overlay || !overlayContext || (!prompt.trim() && !placingProduct) || busy) return;

    const { width, height } = overlay;
    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const context = mask.getContext("2d", { alpha: false });
    if (!context) return;

    const selection = overlayContext.getImageData(0, 0, width, height);
    let hasPaintedArea = false;
    let hasEditableArea = false;
    for (let offset = 0; offset < selection.data.length; offset += 4) {
      const painted = selection.data[offset + 3] >= 128;
      const editable = mode === "protect" ? !painted : painted;
      const value = editable ? 255 : 0;
      selection.data[offset] = value;
      selection.data[offset + 1] = value;
      selection.data[offset + 2] = value;
      selection.data[offset + 3] = 255;
      hasPaintedArea ||= painted;
      hasEditableArea ||= editable;
    }
    if (!hasPaintedArea || !hasEditableArea) {
      setError("Paint a mask and leave some of the image editable.");
      return;
    }

    context.putImageData(selection, 0, 0);
    setError("");

    // The browser puts the result back on the full-size original (compositeMaskedEdit), so
    // the base only feeds the model and can be JPEG: a PNG photo alone would pass Vercel's
    // 4.5 MB request limit.
    const maskUrl = mask.toDataURL("image/png");
    const imageUrl = canvasToJpegDataUrl(source, BASE_IMAGE_BUDGET);

    let productImages: string[] | undefined;
    if (placingProduct) {
      setIsPreparing(true);
      try {
        const chosen = products.filter((product) => selectedProducts.includes(product.id));
        const perReference = Math.floor((REQUEST_IMAGE_BUDGET - imageUrl.length - maskUrl.length) / chosen.length);
        productImages = await Promise.all(chosen
          .map((product) => toJpegDataUrl(product.url, REFERENCE_MAX_SIDE, 0.92, perReference)));
      } catch {
        setError("Could not prepare the product images.");
        return;
      } finally {
        setIsPreparing(false);
      }
    }

    onSubmit(prompt.trim(), {
      image: imageUrl,
      mask: maskUrl,
      ...(productImages ? { productImages } : {}),
    });
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="masked-edit-title"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-5 text-gray-900 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="masked-edit-title" className="text-xl font-bold">Masked edit</h2>
            <p className="text-sm text-gray-600">
              Hard-mask editing with Nano Banana 3. Pixels outside the painted area never change.
            </p>
          </div>
          <button type="button" aria-label="Close masked edit" onClick={onClose} disabled={busy}
            className="rounded px-2 text-xl text-gray-600 hover:bg-gray-100 disabled:opacity-50">×</button>
        </div>

        {canEdit && size && (
          <>
            <fieldset disabled={busy} className="my-4 flex flex-wrap items-end gap-3 text-sm disabled:opacity-60">
              <label className="grid gap-1">
                Area to paint
                <select
                  value={mode}
                  onChange={(event) => setMode(event.target.value === "protect" ? "protect" : "edit")}
                  className="rounded border border-gray-300 p-2"
                >
                  <option value="edit">Area to edit</option>
                  <option value="protect">Area to protect</option>
                </select>
              </label>
              <label className="grid gap-1 self-center">
                Brush size
                <input type="range" min="4" max="80" value={brushSize}
                  onChange={(event) => setBrushSize(event.target.valueAsNumber)} />
              </label>
              <button type="button" aria-pressed={erasing} onClick={() => setErasing(!erasing)}
                className="rounded border border-gray-300 p-2 aria-pressed:bg-blue-100">Eraser</button>
              <button type="button" onClick={clearMask}
                className="rounded border border-gray-300 p-2">Clear mask</button>
              <label className="grid gap-1">
                Import PNG mask
                <input type="file" accept="image/png" onChange={importMask} className="w-44 text-xs" />
              </label>
            </fieldset>

            <div className="relative mx-auto max-w-full overflow-hidden rounded border bg-gray-100"
              style={{ width: Math.min(size.width, 360 * size.width / size.height) }}>
              <canvas ref={sourceCanvas} width={size.width} height={size.height}
                role="img" aria-label="Source image" className="block h-auto w-full" />
              <canvas ref={maskCanvas} width={size.width} height={size.height}
                aria-label="Mask painting surface"
                className="absolute inset-0 h-full w-full touch-none cursor-crosshair opacity-50"
                onPointerDown={(event) => paint(event, true)}
                onPointerMove={(event) => paint(event, false)}
                onPointerUp={stopPainting}
                onPointerCancel={stopPainting}
                onLostPointerCapture={stopPainting} />
            </div>
            <p className="mt-2 text-center text-sm text-gray-600">
              {mode === "protect" ? "Blue areas are protected." : "Blue areas can change."}
              {image && size.width < image.naturalWidth && ` Working size ${size.width} × ${size.height}.`}
            </p>
          </>
        )}

        {!image && !error && <p className="my-4 text-sm text-gray-600">Loading image…</p>}
        {size && !canEdit && <p role="alert" className="my-4 text-sm text-red-700">
          Masked edits need a working image at least 512 pixels wide and high with an aspect ratio between 1:8 and 8:1.
        </p>}

        {products.length > 0 && (
          <fieldset disabled={busy} className="mt-4 text-sm disabled:opacity-60">
            <legend className="font-medium">Place a product</legend>
            <p className="text-gray-600">
              Select product images to place the product in the painted area. It is sized to the scene and never extends past what you paint.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {products.map((product, index) => (
                <button key={product.id} type="button" onClick={() => toggleProduct(product.id)}
                  aria-pressed={selectedProducts.includes(product.id)}
                  aria-label={`Product image ${product.name ?? index + 1}`}
                  className="h-16 w-16 overflow-hidden rounded border-2 border-gray-200 bg-white aria-pressed:border-blue-600 aria-pressed:ring-2 aria-pressed:ring-blue-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={product.url} alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="mt-4 grid gap-1 text-sm font-medium">
          {placingProduct ? "Placement notes (optional)" : "Describe the change"}
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)}
            placeholder={placingProduct ? "Label facing the camera." : "Make the background lighter."}
            disabled={busy} rows={2}
            className="w-full rounded border border-gray-300 p-2 font-normal" />
        </label>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4">
          <GenerationSettingsSummary
            size={MASKED_EDIT_SIZE}
            aspectRatioFallback="Same as image"
            inputImages={2 + selectedProducts.length}
            note={`Masked edits always come back at ${MASKED_EDIT_SIZE}, framed like the source image, whatever the top bar is set to.`}
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="rounded bg-gray-100 px-4 py-2 text-sm disabled:opacity-50">Cancel</button>
          <button type="button" onClick={submit}
            disabled={!canEdit || !hasMarks || (!prompt.trim() && !placingProduct) || busy}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? "Generating…" : placingProduct ? "Place product" : "Generate masked edit"}
          </button>
        </div>
      </section>
    </div>
  );
}
