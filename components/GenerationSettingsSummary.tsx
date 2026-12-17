import { IMAGE_MODEL_LABEL, type ImageSize } from "@/lib/imageModels";
import { estimateImageCost, formatCost } from "@/lib/imagePricing";

interface GenerationSettingsSummaryProps {
  size: ImageSize;
  /** Aspect ratio to show; empty means the model picks it or it follows the source. */
  aspectRatio?: string;
  aspectRatioFallback?: string;
  /** Images sent along with the prompt, for the cost estimate. */
  inputImages?: number;
  note?: string;
}

/** Read-only view of the settings a dialog will generate with; they are chosen in the top bar. */
export default function GenerationSettingsSummary({
  size,
  aspectRatio,
  aspectRatioFallback = "Auto",
  inputImages = 0,
  note = "Change the size and aspect ratio in the top bar.",
}: GenerationSettingsSummaryProps) {
  return (
    <div className="rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
      <dl className="flex flex-wrap gap-x-4 gap-y-1">
        <div className="flex gap-1"><dt className="text-gray-500">Model</dt><dd className="font-medium">{IMAGE_MODEL_LABEL}</dd></div>
        <div className="flex gap-1"><dt className="text-gray-500">Size</dt><dd className="font-medium">{size}</dd></div>
        <div className="flex gap-1"><dt className="text-gray-500">Aspect</dt><dd className="font-medium">{aspectRatio || aspectRatioFallback}</dd></div>
        <div className="flex gap-1">
          <dt className="text-gray-500">Estimated cost</dt>
          <dd className="font-medium" title="Google's list price for the output image and input images. Excludes the model's thinking text.">
            {formatCost(estimateImageCost(size, inputImages))}
          </dd>
        </div>
      </dl>
      {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
    </div>
  );
}
