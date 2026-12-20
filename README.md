# PLCR STUDIO

**AI-Powered Product Composition Tool** - Seamlessly composite products into photorealistic environments using Google's Gemini AI and Excalidraw's intuitive canvas interface.

[![Next.js](https://img.shields.io/badge/Next.js-16.1-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Gemini AI](https://img.shields.io/badge/Nano%20Banana%203-orange)](https://ai.google.dev/)

## 🎯 Overview

PLCR STUDIO is a next-generation product visualization tool that combines the power of Google's Gemini AI with an intuitive annotation interface. Draw arrows and annotations on a canvas to indicate exactly where and how you want products placed in your environment images, and let AI handle the photorealistic compositing.

Perfect for:
- **Product Photography**: Create professional product shots without expensive photoshoots
- **E-commerce**: Generate multiple product placements for A/B testing
- **Marketing**: Quickly prototype product placement concepts
- **Interior Design**: Visualize furniture and decor in real spaces

## ✨ Features

### 🎨 **Intuitive Canvas Interface**
- **Drag & Drop**: Add images directly to dedicated Environment and Product frames
- **Annotation Tools**: Draw arrows, circles, and add text to guide AI placement
- **Layer Management**: Environment and product images automatically stay in back layers for easy annotation
- **Frame-Based Organization**: Separate frames for environment, products, and assets

### 🤖 **AI-Powered Generation**
- **Image model:** Nano Banana 3, the cheapest Gemini image model per image and the only one with hard masks
- **Multiple Aspect Ratios**: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9
- **Smart Prompting**: AI enhances environment generation prompts for photorealism
- **Multi-Reference Support**: Use multiple product images for better understanding of the object

### 🔄 **Iterative Workflow**
- **Generate Environments**: Create photorealistic scenes from text descriptions
- **Compose Products**: Place products with precision using visual annotations
- **Iterate on Results**: Refine individual images with text prompts or a hard mask
- **Create Assets**: Generate standalone objects for later use

### 💾 **Export & Save**
- **Native Excalidraw Export**: Full export dialog with PNG/SVG options
- **Multiple Scales**: Export at 1x, 2x, or 3x resolution
- **Background Control**: Include or exclude canvas background
- **Embed Scene Data**: Optionally include Excalidraw data in exports

## 🚀 Getting Started

### Prerequisites

- **Node.js** 20.9 or higher
- **npm** or **yarn** package manager
- **Google Gemini API Key** ([Get one here](https://ai.google.dev/))

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/baktakt/plcr-studio.git
   cd plcr-studio
   ```

2. **Install dependencies**
   ```bash
   npm install
   # or
   yarn install
   ```

3. **Set up environment variables**

   Create a `.env` file in the root directory:
   ```env
   # Required
   GEMINI_API_KEY=your_gemini_api_key_here

   # Optional: Enable authentication (see Authentication Setup below)
   # ⚠️ WARNING: When AUTH_ENABLED=false, ANYONE can access the application and make API calls
   # This means your GEMINI_API_KEY will be exposed to public use and could incur costs
   # ONLY use AUTH_ENABLED=false for local development on your personal machine
   AUTH_ENABLED=false
   ```

4. **Run the development server**
   ```bash
   npm run dev
   # or
   yarn dev
   ```

5. **Open your browser**

   Navigate to [http://localhost:3000](http://localhost:3000)

## 📖 Usage Guide

### Step 1: Choose Size and Aspect Ratio

Every image is generated with **Nano Banana 3**. The top bar sets the settings all generations use:

- **Image size**: 1K, 2K (default), 4K or 8K.
- **Aspect ratio**: Auto or one of 10 fixed ratios.

Next to them is the estimated cost per image at Google's list price. Each dialog shows the settings it will use and its estimate, which also counts the input images. Masked edits are generated at 2K and come back at the source image's full size: only the painted area changes.

| Size | Estimated cost per image |
|---|---|
| 1K | $0.034 |
| 2K | $0.050 |
| 4K | $0.113 |
| 8K | $0.340 |

The prices live in `lib/imagePricing.ts` (checked 2026-12-17 against [Google's pricing page](https://aistudio.google.com/docs/pricing)). The estimate leaves out the model's thinking text, which is usually a small extra.

### Step 2: Set Up Your Environment

**Option A: Generate Environment**
1. Click the "Generate Environment" button (image icon)
2. Describe the scene you want (e.g., "modern minimalist living room with large windows")
3. The AI will enhance your prompt and generate a photorealistic environment
4. The image is automatically placed in the Environment frame

**Option B: Upload Environment**
1. Drag and drop an image into the Environment frame
2. The image automatically positions at the back layer for annotations

### Step 3: Add Your Products

1. Drag and drop product images into the Product frame
2. Multiple product images help the AI understand the object better
3. Products automatically layer behind annotations

### Step 4: Annotate Placement

Use Excalidraw's tools to show the AI where to place products:
- **Arrows**: Point to exact placement locations
- **Circles**: Highlight areas of interest
- **Text**: Add specific instructions or notes

### Step 5: Generate Composition

1. Click the "Generate Image" button (sparkles icon)
2. The AI will:
   - Analyze your annotations
   - Understand product perspectives from multiple reference images
   - Composite the product into the scene
   - Match lighting, shadows, and perspective
3. The result appears on the canvas as a new image

### Step 6: Iterate & Refine

- Select an image on the canvas to open the image actions.
- **Improve Image** applies a text edit to the image.
- **Save to Disk** downloads the selected image.

#### Masked edits

1. Select the image and choose **Masked edit**.
2. Paint the area to edit. To keep a product fixed while changing its setting, choose **Area to protect** and paint over the product. You can also import a PNG mask matching the source or working image size. White marks the editable area and black protects the rest.
3. Describe the change and choose **Generate masked edit**. The result appears as a new image on the canvas.

#### Placing a product with a mask

Select the environment image and choose **Masked edit**. The images in the Product frame appear under **Place a product** and start selected (up to 4). Paint where the product should go, optionally add notes such as "label facing the camera", and choose **Place product**. The product is sized to the scene and never extends past the painted area, and every pixel outside it stays unchanged. This also works on a generated image: select the product images in the dialog yourself.

Use this when the background must stay pixel-exact. Use the annotation flow (**Generate Image**) for changes that are not tied to one area.

Masked edits use Nano Banana 3. The model edits a copy scaled to Gemini's 2K limit for masked edits: for an image with aspect ratio r, the width may be at most √(2048²·r) and the height at most √(2048²/r), each rounded down to a multiple of 16. Each side must be at least 512 pixels. The browser then scales the edit back up and takes from it only the painted area, so the rest of the result is the original image at its full size.

Requests and responses stay within Vercel's 4.5 MB function limits: the browser sends images as JPEG sized to fit about 4 MB in total, and the API streams its responses, which Vercel does not cap.

## 🏗️ Project Structure

```
plcr-studio/
├── app/
│   ├── api/
│   │   ├── generate-environment/  # Environment generation endpoint
│   │   ├── generate-combination/  # Product composition endpoint
│   │   ├── generate-asset/        # Standalone asset generation endpoint
│   │   └── generate-improvement/  # Text and masked image edits
│   ├── globals.css                # Global styles
│   ├── layout.tsx                 # Root layout
│   └── page.tsx                   # Main page
├── components/
│   ├── CanvasWorkspace.tsx        # Main workspace orchestrator
│   ├── EnhancedExcalidrawCanvas.tsx # Canvas with AI integration
│   ├── InitialEnvironmentDialog.tsx # Environment setup dialog
│   ├── IteratePromptDialog.tsx    # Iteration prompt dialog
│   └── MaskedEditDialog.tsx       # Paint or import a hard mask
├── hooks/
│   ├── useGenerationManager.ts    # Generation workflow management
│   └── useImageMetadata.ts        # Image tracking and classification
├── types/
│   └── canvas.ts                  # TypeScript type definitions
└── README.md
```

## 🔧 Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GEMINI_API_KEY` | Yes | Your Google Gemini API key |
| `AUTH_ENABLED` | No | Set to `true` to enable authentication (default: `false`). **⚠️ WARNING**: When `false`, anyone can access and use your API key. **Only use `false` for local development.** |
| `NEXTAUTH_SECRET` | If auth enabled | Secret for NextAuth.js session encryption |
| `NEXTAUTH_URL` | If auth enabled | Your application URL (e.g., `http://localhost:3000`) |
| `GOOGLE_CLIENT_ID` | If auth enabled | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | If auth enabled | Google OAuth client secret |
| `ALLOWED_EMAILS` | **Yes** (if auth enabled) | Comma-separated list of allowed email addresses. **Must be explicitly set** - if empty, no users can sign in. |

### Authentication Setup

Authentication is **optional** and disabled by default.

> ⚠️ **SECURITY WARNING**: When `AUTH_ENABLED=false`, your application is **completely open to the public**. Anyone who discovers your URL can:
> - Access the application interface
> - Make unlimited API calls using your GEMINI_API_KEY
> - Potentially incur significant costs on your Google Cloud account
>
> **Recommendation**:
> - **ONLY use `AUTH_ENABLED=false` for local development** on your personal machine (localhost)
> - **ALWAYS enable authentication** (`AUTH_ENABLED=true`) for:
>   - Production deployments
>   - Staging/testing environments
>   - Any instance accessible from the internet
>   - Shared development environments

To enable Google OAuth authentication:

#### 1. Create Google OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Create a new project or select existing one
3. Navigate to **APIs & Services** > **Credentials**
4. Click **Create Credentials** > **OAuth client ID**
5. Select **Web application**
6. Add authorized redirect URIs:
   - Development: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://yourdomain.com/api/auth/callback/google`
7. Copy your **Client ID** and **Client Secret**

#### 2. Configure Environment Variables

Add to your `.env` file:

```env
# Enable authentication
AUTH_ENABLED=true

# NextAuth configuration
NEXTAUTH_SECRET=your_generated_secret_here
NEXTAUTH_URL=http://localhost:3000  # Change for production

# Google OAuth credentials
GOOGLE_CLIENT_ID=your_google_client_id_here
GOOGLE_CLIENT_SECRET=your_google_client_secret_here

# Required: Explicitly list allowed email addresses
# If left empty, NO users will be able to sign in
ALLOWED_EMAILS=yourname@gmail.com,teammate@company.com
```

Generate a secure `NEXTAUTH_SECRET`:
```bash
openssl rand -base64 32
```

#### Configuring Allowed Users

**IMPORTANT**: When authentication is enabled, you **must** explicitly configure which users can access the application.

1. Add the `ALLOWED_EMAILS` environment variable to your `.env`:
   ```env
   ALLOWED_EMAILS=user1@example.com,user2@example.com,admin@yourdomain.com
   ```

2. Separate multiple emails with commas
3. Users not on the list will see an "Access Denied" error page
4. **If `ALLOWED_EMAILS` is empty, NO users will be able to sign in** (security by default)

#### 3. Restart Development Server

```bash
npm run dev
```

#### 4. Test Authentication

1. Navigate to `http://localhost:3000`
2. You'll be redirected to the sign-in page
3. Click "Sign in with Google"
4. Authorize the application
5. You'll be redirected back to the canvas

#### Adding More Providers

The system is designed to support multiple auth providers. To add Microsoft, GitHub, or other providers:

1. Install the provider if needed (most are included with NextAuth.js)
2. Update `auth.ts` to include the new provider
3. Add provider credentials to `.env`
4. Update the sign-in page UI

Example for Microsoft provider:

```typescript
// In auth.ts
import MicrosoftProvider from "next-auth/providers/microsoft";

providers: [
  GoogleProvider({ /* ... */ }),
  MicrosoftProvider({
    clientId: process.env.MICROSOFT_CLIENT_ID!,
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
  }),
]
```

### API Routes

All API routes are server-side and located in `app/api/`:

- **POST /api/generate-environment** - Generate photorealistic environments from text
- **POST /api/generate-combination** places products into environments using annotations.
- **POST /api/generate-improvement** edits an image with a prompt and an optional `mask` PNG data URL. With a mask, `productImages` (up to 4 data URLs) adds product references and makes the prompt optional.
- **POST /api/generate-asset** generates a standalone object.

### Model Configuration

`lib/imageModels.ts` defines the model, sizes and aspect ratios. All image requests go to Nano Banana 3 (`gemini-nano-banana-3`) through the Gemini Interactions API; the API rejects any other `model` value. Environment and asset prompt enhancement uses `gemini-3.5-flash-lite`.

See the [Gemini hard-mask editing documentation](https://aistudio.google.com/docs/image-generation#hard-mask-editing) for the provider's mask format and image limits.

## 🎨 How It Works

### 1. **Image Classification**

Images are automatically classified based on their frame membership:
- **Environment**: Images in the Environment frame (placed at back layer)
- **Product**: Images in the Product frame (placed at back layer)
- **Asset**: Images outside frames (loose objects)
- **Generated**: AI-generated composition results

### 2. **Layer Management**

The system maintains a strict layer hierarchy:
```
[Frames] → [Environment Images] → [Product Images] → [Annotations & Other Elements]
```

This ensures annotations always appear on top of images for clear guidance.

### 3. **AI Composition Pipeline**

1. **Capture Canvas**: Export canvas to sketch image (with annotations)
2. **Resize Images**: Optimize images for API (sketch: 1024px, others: 2048px)
3. **Build Prompt**: Construct detailed instructions for the AI
4. **API Call**: Send to Gemini with image config (aspect ratio, quality)
5. **Render Result**: Add generated image to canvas

### 4. **Prompt Enhancement**

For environment generation, user prompts are enhanced with:
- Photography terminology (focal length, depth of field, bokeh)
- Lighting details (golden hour, soft light, shadows)
- Texture and material descriptions
- Composition guidelines (rule of thirds, leading lines)
- Quality emphasis (high resolution, sharp detail)

## 🤝 Contributing

We welcome contributions from the community! Here's how you can help:

### Reporting Bugs

1. **Search existing issues** to avoid duplicates
2. **Create a new issue** with:
   - Clear, descriptive title
   - Steps to reproduce
   - Expected vs actual behavior
   - Screenshots if applicable
   - Environment details (OS, browser, Node version)

### Suggesting Features

1. **Check the roadmap** and existing feature requests
2. **Open an issue** with the `enhancement` label
3. Describe:
   - The problem you're trying to solve
   - Your proposed solution
   - Alternative solutions considered
   - Example use cases

### Code Contributions

1. **Fork the repository**
   ```bash
   git clone https://github.com/baktakt/plcr-studio.git
   cd plcr-studio
   git remote add upstream https://github.com/originalowner/plcr-studio.git
   ```

2. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

3. **Make your changes**
   - Follow existing code style and conventions
   - Write clear, concise commit messages
   - Add comments for complex logic
   - Update documentation as needed

4. **Test thoroughly**
   ```bash
   npm run build  # Ensure builds successfully
   npm run dev    # Test in development mode
   ```

5. **Commit your changes**
   ```bash
   git add .
   git commit -m "feat: add amazing feature"
   # or
   git commit -m "fix: resolve issue with layer ordering"
   ```

   Use conventional commit messages:
   - `feat:` - New features
   - `fix:` - Bug fixes
   - `docs:` - Documentation changes
   - `style:` - Code style changes (formatting, etc.)
   - `refactor:` - Code refactoring
   - `test:` - Adding or updating tests
   - `chore:` - Maintenance tasks

6. **Push to your fork**
   ```bash
   git push origin feature/your-feature-name
   ```

7. **Create a Pull Request**
   - Go to the original repository
   - Click "New Pull Request"
   - Select your fork and branch
   - Fill out the PR template with:
     - Description of changes
     - Related issue numbers
     - Testing performed
     - Screenshots (if UI changes)

### Development Guidelines

- **Code Style**: Follow the existing TypeScript/React patterns
- **File Organization**: Keep components modular and well-organized
- **Type Safety**: Use TypeScript types, avoid `any` when possible
- **Comments**: Add comments for complex logic, not obvious code
- **Performance**: Consider performance impact of changes
- **Accessibility**: Ensure UI changes are accessible

### Pull Request Review Process

1. **Automated Checks**: PR must pass build checks
2. **Code Review**: Maintainers will review your code
3. **Feedback**: Address any requested changes
4. **Approval**: Once approved, PR will be merged
5. **Recognition**: Contributors added to acknowledgments

## 📝 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

### Technologies

- **[Next.js](https://nextjs.org/)** - React framework for production
- **[Excalidraw](https://excalidraw.com/)** - Virtual whiteboard for sketching
- **[Google Gemini AI](https://ai.google.dev/)** - Multimodal AI for image generation
- **[TypeScript](https://www.typescriptlang.org/)** - Type-safe JavaScript
- **[Tailwind CSS](https://tailwindcss.com/)** - Utility-first CSS framework

### Inspiration

This project was inspired by the need for accessible, AI-powered product visualization tools for small businesses and individual creators who can't afford expensive photoshoots.

## 📬 Support & Contact

- **Issues**: [GitHub Issues](https://github.com/baktakt/plcr-studio/issues)
- **Discussions**: [GitHub Discussions](https://github.com/baktakt/plcr-studio/discussions)

---

**Made with ❤️ for the open-source community**

*Star ⭐ this repository if you find it helpful!*
