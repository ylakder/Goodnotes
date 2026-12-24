//App.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import NotebookEditor from "./NotebookEditor";
import { flushOfflineDatabase } from "./offlineDatabase";
import {
  deleteCoverImage,
  deletePdfBytes,
  loadCoverImage,
  saveCoverImage,
  savePdfBytes,
} from "./pdfStorage";
import {
  BookOpen,
  Clock3,
  Grid2X2,
  LayoutDashboard,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  X,
  FileUp,
  Sun,
  Moon,
  RotateCcw,
  Save,
  CheckCircle2,
} from "lucide-react";
import "./App.css";
import type { PageTemplate } from "./types";


export type Notebook = {
  id: number;
  title: string;
  category: string;
  updated: string;
  pages: number;
  color: string;
  favorite: boolean;
  kind?: "notebook" | "pdf";
  pdfPath?: string;
  coverId?: string;
  coverImage?: boolean;
};

type Section = "library" | "recent" | "favorites" | "trash" | "settings";
type ThemeMode = "light" | "dark";
const THEME_STORAGE_KEY = "goodnotes-theme-mode";

const NOTEBOOKS_STORAGE_KEY = "goodnotes-library-items-v1";
const TRASH_STORAGE_KEY = "goodnotes-trash-items-v1";

const LANGUAGE_STORAGE_KEY = "goodnotes-language";
type AppLanguage = "en" | "ar";
const AR_TRANSLATIONS: Record<string, string> = {
  "My Library": "مكتبتي",
  "Recent": "الأخيرة",
  "Favorites": "المفضلة",
  "Trash": "سلة المحذوفات",
  "Settings": "الإعدادات",
  "My Workspace": "مساحة عملي",
  "Offline · This device": "دون اتصال · هذا الجهاز",
  "WORKSPACE": "مساحة العمل",
  "ORGANIZE": "التنظيم",
  "All notebooks & PDFs": "جميع الدفاتر وملفات PDF",
  "Storage": "التخزين",
  "Local": "محلي",
  "Your notebooks and PDFs are on this device.": "دفاترك وملفات PDF محفوظة على هذا الجهاز.",
  "On this device": "على هذا الجهاز",
  "Offline workspace": "مساحة عمل دون اتصال",
  "Your data stays on this device": "تبقى بياناتك على هذا الجهاز",
  "Workspace": "مساحة العمل",
  "Search notebooks & PDFs...": "ابحث في الدفاتر وملفات PDF",
  "Try another title": "جرّب عنوانًا آخر",
  "Create a notebook or import a PDF book": "أنشئ دفترًا أو استورد كتاب PDF",
  "Import PDF": "استيراد PDF",
  "Importing...": "جارٍ الاستيراد...",
  "New notebook": "دفتر جديد",
  "PREFERENCES": "التفضيلات",
  "Manage your workspace and application preferences.": "أدر مساحة عملك وتفضيلات التطبيق.",
  "Appearance": "المظهر",
  "Choose the look of the entire application.": "اختر مظهر التطبيق بالكامل.",
  "Light": "فاتح",
  "Dark": "داكن",
  "Application": "التطبيق",
  "Goodnotes desktop application": "تطبيق Goodnotes لسطح المكتب",
  "Version 1.0.0": "الإصدار 1.0.0",
  "Your personal notebook and PDF library": "دفاترك وملفات PDF الشخصية",
  "Language": "اللغة",
  "Choose the application language.": "اختر لغة التطبيق.",
  "English": "الإنجليزية",
  "العربية": "العربية",
  "RECOVERY": "الاستعادة",
  "Deleted notebooks and PDF books will appear here.": "ستظهر هنا الدفاتر وكتب PDF المحذوفة.",
  "Your trash is empty": "سلة المحذوفات فارغة",
  "Deleted items will appear here.": "ستظهر العناصر المحذوفة هنا.",
  "Restore": "استعادة",
  "Delete forever": "حذف نهائي",
  "UNSAVED CHANGES": "تغييرات غير محفوظة",
  "Save before leaving?": "هل تريد الحفظ قبل المغادرة؟",
  "Your latest changes have not been saved yet. Would you like to save them before leaving this page?": "لم تُحفظ تغييراتك الأخيرة بعد. هل تريد حفظها قبل مغادرة هذه الصفحة؟",
  "Cancel": "إلغاء",
  "Saving…": "جارٍ الحفظ…",
  "Save and exit": "حفظ وخروج",
  "Could not save your changes. Please try again.": "تعذر حفظ تغييراتك. يرجى المحاولة مجددًا.",
  "YOUR COLLECTION": "مجموعتك",
  "No items found": "لم يتم العثور على عناصر",
  "Create new notebook": "إنشاء دفتر جديد",
  "Start with a blank page": "ابدأ بصفحة فارغة",
  "Import PDF book": "استيراد كتاب PDF",
  "Write & highlight on any PDF": "اكتب وأضف تمييزات على أي ملف PDF",
  "GOODNOTES": "GOODNOTES",
  "Made for your ideas.": "صُمم لأفكارك.",
  "NEW CREATION": "إنشاء جديد",
  "Create a notebook": "إنشاء دفتر",
  "Create notebook": "إنشاء دفتر",
  "Choose a design": "اختر تصميمًا",
  "Upload cover image": "تحميل صورة للغلاف",
  "Upload image": "تحميل صورة",
  "cover": "الغلاف",
  "JPG, PNG, WEBP, GIF, BMP or AVIF · up to 15 MB": "JPG أو PNG أو WEBP أو GIF أو BMP أو AVIF · حتى 15 ميغابايت",
  "Yes, delete": "نعم، احذف",
  "Change": "تغيير",
  "will be moved to the Trash. You can review it there later.": "سيُنقل إلى سلة المحذوفات. يمكنك مراجعته هناك لاحقًا.",
  "Choose a page template": "اختر قالب الصفحة",
  "Choose your notebook cover": "اختر غلاف الدفتر",
  "PERSONALIZE YOUR BOOK": "تخصيص كتابك",
  "Choose a PDF cover": "اختر غلاف ملف PDF",
  "Choose an image from your device": "اختر صورة من جهازك",
  "JPG, PNG, WEBP, GIF, BMP or AVIF": "JPG أو PNG أو WEBP أو GIF أو BMP أو AVIF",
  "Are you sure you want to delete?": "هل أنت متأكد أنك تريد الحذف؟",
  "Library": "المكتبة",
  "Save": "حفظ",
  "Saving": "جارٍ الحفظ",
  "Saved": "تم الحفظ",
  "Bookmarked": "تم وضع إشارة مرجعية",
  "Bookmark": "إشارة مرجعية",
  "Export": "تصدير",
  "Draw": "رسم",
  "Eraser": "ممحاة",
  "Undo": "تراجع",
  "Redo": "إعادة",
  "Size": "الحجم",
  "Color library": "مكتبة الألوان",
  "Choose a color or star up to four favorites": "اختر لونًا أو أضف حتى أربعة ألوان إلى المفضلة",
  "All colors": "كل الألوان",
  "Custom color": "لون مخصص",
  "OPACITY": "العتامة",
  "STROKE STYLE": "نمط الخط",
  "Retry": "إعادة المحاولة",
  "Bookmarks": "الإشارات المرجعية",
  "No bookmarks yet.": "لا توجد إشارات مرجعية بعد.",
  "Export pages": "تصدير الصفحات",
  "Export the selected range as a PDF file.": "تصدير النطاق المحدد كملف PDF.",
  "to": "إلى",
  "Export PDF": "تصدير PDF",
  "Add page": "إضافة صفحة",
  "Page": "صفحة",
  "Auto": "تلقائي",
  "Could not open this page": "تعذر فتح هذه الصفحة",
  "Back to Library": "العودة إلى المكتبة",
  "Preparing your page": "جارٍ تجهيز الصفحة",
  "The book will open as soon as the page is ready.": "سيُفتح الكتاب فور تجهيز الصفحة.",
  "Back to library": "العودة إلى المكتبة",
  "Add or remove bookmark on this page": "إضافة أو إزالة إشارة مرجعية لهذه الصفحة",
  "View bookmarks": "عرض الإشارات المرجعية",
  "Export selected pages as PDF": "تصدير الصفحات المحددة كملف PDF",
  "Freehand drawing": "رسم حر",
  "Erase complete strokes by touching them": "امسح الخطوط بالكامل بلمسها",
  "Undo (Ctrl + Z)": "تراجع (Ctrl + Z)",
  "Redo (Ctrl + Y)": "إعادة (Ctrl + Y)",
  "Adjust eraser diameter": "ضبط قطر الممحاة",
  "Eraser diameter": "قطر الممحاة",
  "Favorite pen colors": "ألوان القلم المفضلة",
  "Open color library and manage favorites": "فتح مكتبة الألوان وإدارة المفضلة",
  "Color library and favorites": "مكتبة الألوان والمفضلة",
  "Remove from favorites": "إزالة من المفضلة",
  "Add to favorites": "إضافة إلى المفضلة",
  "Choose a custom color": "اختر لونًا مخصصًا",
  "Save current color to the library": "حفظ اللون الحالي في المكتبة",
  "Close color library": "إغلاق مكتبة الألوان",
  "Pen settings": "إعدادات القلم",
  "Open pen settings": "فتح إعدادات القلم",
  "Restore this tool's default settings": "استعادة الإعدادات الافتراضية لهذه الأداة",
  "Save current thickness in first preset": "حفظ السُمك الحالي في الإعداد الأول",
  "Close bookmarks": "إغلاق الإشارات المرجعية",
  "Close": "إغلاق",
  "Enter page number and press Enter": "أدخل رقم الصفحة واضغط Enter",
  "Zoom out (Ctrl + -)": "تصغير (Ctrl + -)",
  "Zoom in (Ctrl + +)": "تكبير (Ctrl + +)",
  "Reset zoom (Ctrl + 0)": "إعادة ضبط التكبير (Ctrl + 0)",
  "Blank": "فارغة",
  "Ruled": "مسطرة",
  "Narrow ruled": "مسطرة ضيقة",
  "Grid": "شبكة",
  "Dotted": "منقطة",
  "Graph": "بيانية",
  "Cornell": "كورنيل",
  "Midnight": "منتصف الليل",
  "Sage Garden": "حديقة المريمية",
  "Terracotta": "طيني",
  "Lavender": "لافندر",
  "Ocean": "محيط",
  "Rose": "وردي",
  "Linen": "كتان",
  "Forest": "غابة",
  "Marble": "رخام",
  "Sunset": "غروب",
  "Monochrome": "أحادي اللون",
  "Sky": "سماء",
  "READING EDITION": "نسخة للقراءة",
  "PERSONAL COLLECTION": "مجموعة شخصية",
  "page": "صفحة",
  "pages": "صفحات",
  "Every thought.": "كل فكرة.",
  "every thought.": "كل فكرة.",
  "PERSONALIZE YOUR LIBRARY": "تخصيص مكتبتك",
  "LIBRARY": "المكتبة",
  "Deep navy with a refined gold detail": "أزرق داكن مع لمسة ذهبية أنيقة",
  "Soft botanical green": "أخضر نباتي هادئ",
  "Warm earthy tones": "ألوان ترابية دافئة",
  "Calm lilac and violet": "درجات ليلكية وبنفسجية هادئة",
  "Layered blue gradients": "تدرجات زرقاء متعددة",
  "Elegant blush pink": "وردي ناعم وأنيق",
  "Minimal warm paper texture": "ملمس ورقي دافئ وبسيط",
  "Dark green with a classic feel": "أخضر داكن بطابع كلاسيكي",
  "Cool stone-inspired pattern": "نقشة مستوحاة من الحجر البارد",
  "Amber and coral gradient": "تدرج كهرماني ومرجاني",
  "Modern black and white": "أبيض وأسود عصري",
  "Airy blue with a clean finish": "أزرق هادئ بمظهر نظيف",
  "Fountain pen": "قلم حبر سائل",
  "Ballpoint pen": "قلم جاف",
  "Brush pen": "قلم فرشاة",
  "Highlighter": "قلم تمييز",
  "Pencil": "قلم رصاص",
  "Laser pointer": "مؤشر ليزر",
  "Fountain": "حبر سائل",
  "Ballpoint": "جاف",
  "Brush": "فرشاة",
  "Laser": "ليزر",
  "Expressive ink for everyday writing": "حبر انسيابي للكتابة اليومية",
  "Consistent and precise writing": "كتابة دقيقة ومتناسقة",
  "Bold strokes and lettering": "خطوط عريضة وكتابة بارزة",
  "Transparent highlighting": "تمييز شفاف",
  "Soft sketching and shading": "رسم وتظليل ناعم",
  "A temporary pointer trail that fades away": "أثر مؤشر مؤقت يتلاشى تدريجيًا",
  "YOUR CREATIVE SPACE": "مساحتك الإبداعية",
  "A space for": "مساحة لكل",
  "Keep your ideas organized, annotate your PDF books,": "نظّم أفكارك، وأضف ملاحظاتك إلى كتب PDF،",
  "and make every page count.": "واجعل لكل صفحة قيمة.",
  "Importing PDF...": "جارٍ استيراد PDF...",
  "Change cover": "تغيير الغلاف",
  "Rename": "إعادة تسمية",
  "PDF Document": "مستند PDF",
  "Save cover": "حفظ الغلاف",
  "Replace image": "استبدال الصورة",
  "Choose another image": "اختيار صورة أخرى",
  "Browse images": "استعراض الصور",
  "Name": "الاسم",
  "From page": "من الصفحة",
  "To page": "إلى الصفحة",
  "Available pages: ": "الصفحات المتاحة: ",
  ". The current page is selected by default.": ". الصفحة الحالية محددة افتراضيًا.",
  "Preparing…": "جارٍ التجهيز…",
  "Creating notebook": "جارٍ إنشاء الدفتر",
  "Saving notebook data to this device…": "جارٍ حفظ بيانات الدفتر على هذا الجهاز…",
  "Finishing database transactions…": "جارٍ إنهاء عمليات قاعدة البيانات…",
  "Confirming saved data…": "جارٍ التحقق من حفظ البيانات…",
  "Finalizing the library entry…": "جارٍ إنهاء إضافة الدفتر إلى المكتبة…",
  "Notebook saved": "تم حفظ الدفتر",
  "Your notebook is safely stored on this device.": "تم حفظ دفترك بأمان على هذا الجهاز.",
  "Importing PDF": "جارٍ استيراد PDF",
  "Preparing local database storage…": "جارٍ تجهيز التخزين المحلي…",
  "Writing PDF data in verified chunks…": "جارٍ كتابة بيانات PDF على أجزاء والتحقق منها…",
  "PDF data stored. Saving book details…": "تم تخزين بيانات PDF. جارٍ حفظ تفاصيل الكتاب…",
  "Verifying all database transactions…": "جارٍ التحقق من جميع عمليات قاعدة البيانات…",
  "Waiting for durable database confirmation…": "بانتظار تأكيد الحفظ الدائم في قاعدة البيانات…",
  "Finalizing the book in your library…": "جارٍ إنهاء إضافة الكتاب إلى مكتبتك…",
  "PDF saved": "تم حفظ PDF",
  "The book is stored and ready to open.": "تم تخزين الكتاب وأصبح جاهزًا للفتح.",
  "Restore this notebook": "استعادة هذا الدفتر",
  "Delete permanently": "حذف نهائي",
  "Grid view": "عرض شبكي",
  "Move to trash": "نقل إلى سلة المحذوفات",
  "More options": "خيارات إضافية",
  "e.g. My new ideas": "مثال: أفكاري الجديدة",
  "Permanently delete": "حذف نهائي",
  "This cannot be undone.": "لا يمكن التراجع عن هذا الإجراء.",
  "Trash. You can review it there later.": "سلة المحذوفات. يمكنك مراجعته هناك لاحقًا.",
  "In trash": "في سلة المحذوفات",
  "Available pages:": "الصفحات المتاحة:",
  "Page navigation": "التنقل بين الصفحات",
  "PDF page": "صفحة PDF",
  "Save color": "حفظ اللون",
  "Reset tool": "إعادة ضبط الأداة",
  "SMART WRITING": "الكتابة الذكية",
  "Show recognition panel": "عرض لوحة التعرّف",
  "Separate letter": "حرف منفصل",
  "Connected word": "كلمة متصلة",
  "Ignored": "متجاهَل",
  "Confirmed": "مؤكد",
  "Likely": "محتمل",
  "Unsure": "غير مؤكد",
  "Not writing": "ليس كتابة",
  "Close to": "قريب من",
  "Moved to the line": "حوذي على السطر",
  "Straight line": "خط مستقيم",
  "Shape": "شكل",
  "Too large": "كبير جداً",
  "Scribble": "خربشة",
  "Dot": "نقطة",
  "Word": "كلمة",
  "Align letters to the line": "محاذاة الحروف على السطر",
  "THICKNESS": "السُمك",
  "Solid": "متصل",
  "Dashed": "متقطع",
  "New changes are still waiting to be saved. Please try again.": "لا تزال هناك تغييرات جديدة بانتظار الحفظ. يرجى المحاولة مجددًا.",
  "Save failed. Your changes are still here; try again.": "فشل الحفظ. لا تزال تغييراتك موجودة؛ حاول مجددًا.",
  "PDF data is missing or empty.": "بيانات ملف PDF مفقودة أو فارغة.",
  "The selected file is not a valid PDF document.": "الملف المحدد ليس مستند PDF صالحًا.",
  "Unable to read this PDF.": "تعذرت قراءة ملف PDF هذا.",
  "The first page cannot be greater than the last page.": "لا يمكن أن يكون رقم الصفحة الأولى أكبر من رقم الصفحة الأخيرة.",
  "The PDF is still loading. Please try again when it has finished.": "لا يزال ملف PDF قيد التحميل. يرجى المحاولة بعد اكتمال التحميل.",
  "Direct PDF export is available in the Goodnotes desktop app.": "تصدير PDF مباشرة متاح في تطبيق Goodnotes لسطح المكتب.",
  "The PDF could not be exported.": "تعذر تصدير ملف PDF.",
  "Could not prepare the selected pages.": "تعذر تجهيز الصفحات المحددة.",
  "Your favorites": "عناصرك المفضلة",
  "Recently viewed": "عُرضت مؤخرًا",
  "Your notebooks & books": "دفاترك وكتبك",
  "item": "عنصر",
  "items": "عناصر",
  "Try another search, create a notebook, or import a PDF book.": "جرّب بحثًا آخر، أو أنشئ دفترًا، أو استورد كتاب PDF.",
  "Notebook name": "اسم الدفتر",
  "A clean empty page": "صفحة فارغة ونظيفة",
  "Classic writing lines": "سطور كتابة تقليدية",
  "Closer lines for compact notes": "سطور متقاربة للملاحظات المكثفة",
  "Even square grid": "شبكة مربعات متساوية",
  "Flexible dot grid": "شبكة نقاط مرنة",
  "Fine engineering grid": "شبكة هندسية دقيقة",
  "Notes, cues and summary": "ملاحظات وتلميحات وملخص",
  "Save to database (Ctrl + S)": "حفظ في قاعدة البيانات (Ctrl + S)",
  "Bookmarked page": "صفحة عليها إشارة مرجعية",
  "Add a new page": "إضافة صفحة جديدة",
  "Import a PDF book from your device": "استيراد كتاب PDF من جهازك",
  "Application theme": "مظهر التطبيق",
  "Use a color": "استخدام لون",
  "The notebook could not be saved to the database. Please try again.": "تعذر حفظ الدفتر في قاعدة البيانات. يرجى المحاولة مجددًا.",
  "Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.": "يرجى اختيار صورة بصيغة JPG أو PNG أو WEBP أو GIF أو BMP أو AVIF.",
  "The PDF could not be imported. Please try again.": "تعذر استيراد ملف PDF. يرجى المحاولة مجددًا.",
  "Please choose an image smaller than 15 MB.": "يرجى اختيار صورة يقل حجمها عن 15 ميغابايت.",
  "The cover could not be saved. Your existing cover has been kept.": "تعذر حفظ الغلاف. تم الاحتفاظ بالغلاف الحالي.",
  "Select a color": "اختر لونًا",
};
function translateArabicText(value: string): string {
  const trimmed = value.trim();
  const dynamicBookmark = trimmed.match(/^Bookmarks \((\d+)\)$/);
  if (dynamicBookmark) return value.replace(trimmed, `الإشارات المرجعية (${dynamicBookmark[1]})`);
  const pageMatch = trimmed.match(/^Page (\d+)$/);
  if (pageMatch) return value.replace(trimmed, `صفحة ${pageMatch[1]}`);
  const pagesTrash = trimmed.match(/^(\d+) pages? · In trash$/);
  if (pagesTrash) return value.replace(trimmed, `${pagesTrash[1]} صفحة · في سلة المحذوفات`);
  const deleting = trimmed.match(/^Permanently delete “(.+?)”\? This cannot be undone\.$/);
  if (deleting) return value.replace(trimmed, `حذف «${deleting[1]}» نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.`);
  const openItem = trimmed.match(/^Open (PDF book|notebook) (.+)$/);
  if (openItem) return value.replace(trimmed, `فتح ${openItem[1] === "PDF book" ? "كتاب PDF" : "الدفتر"} ${openItem[2]}`);
  const deleteItem = trimmed.match(/^Delete (.+)$/);
  if (deleteItem) return value.replace(trimmed, `حذف ${deleteItem[1]}`);
  const optionsItem = trimmed.match(/^More options for (.+)$/);
  if (optionsItem) return value.replace(trimmed, `خيارات إضافية لـ ${optionsItem[1]}`);
  const pageRange = trimmed.match(/^Available pages: (\d+)–(\d+)\. The current page is selected by default\.$/);
  if (pageRange) return value.replace(trimmed, `الصفحات المتاحة: ${pageRange[1]}–${pageRange[2]}. الصفحة الحالية محددة افتراضيًا.`);
  const favoriteColor = trimmed.match(/^Use favorite color (.+)$/);
  if (favoriteColor) return value.replace(trimmed, `استخدم اللون المفضل ${favoriteColor[1]}`);
  const useColor = trimmed.match(/^Use (.+)$/);
  if (useColor) return value.replace(trimmed, `استخدم ${useColor[1]}`);
  const selectColor = trimmed.match(/^Select (.+)$/);
  if (selectColor) return value.replace(trimmed, `اختر ${selectColor[1]}`);
  const favoritesCount = trimmed.match(/^(\d+)\/4 favorites selected$/);
  if (favoritesCount) return value.replace(trimmed, `تم اختيار ${favoritesCount[1]} من 4 ألوان مفضلة`);
  const pageRangeError = trimmed.match(/^Enter page numbers between 1 and (\d+)\.$/);
  if (pageRangeError) return value.replace(trimmed, `أدخل أرقام صفحات بين 1 و${pageRangeError[1]}.`);
  const missingPage = trimmed.match(/^Page (\d+) is not ready yet\.$/);
  if (missingPage) return value.replace(trimmed, `الصفحة ${missingPage[1]} ليست جاهزة بعد.`);
  const preparePage = trimmed.match(/^Could not prepare page (\d+)\.$/);
  if (preparePage) return value.replace(trimmed, `تعذر تجهيز الصفحة ${preparePage[1]}.`);
  const translated = AR_TRANSLATIONS[trimmed];
  if (!translated) return value;
  return value.replace(trimmed, translated);
}
function restoreEnglishText(value: string): string {
  const reverse = Object.fromEntries(Object.entries(AR_TRANSLATIONS).map(([en, ar]) => [ar, en]));
  const trimmed = value.trim();
  if (reverse[trimmed]) return value.replace(trimmed, reverse[trimmed]);
  const bookmark = trimmed.match(/^الإشارات المرجعية \((\d+)\)$/);
  if (bookmark) return value.replace(trimmed, `Bookmarks (${bookmark[1]})`);
  const page = trimmed.match(/^صفحة (\d+)$/);
  if (page) return value.replace(trimmed, `Page ${page[1]}`);
  const favoritesCount = trimmed.match(/^تم اختيار (\d+) من 4 ألوان مفضلة$/);
  if (favoritesCount) return value.replace(trimmed, `${favoritesCount[1]}/4 favorites selected`);
  const pageRange = trimmed.match(/^أدخل أرقام صفحات بين 1 و(\d+)\.$/);
  if (pageRange) return value.replace(trimmed, `Enter page numbers between 1 and ${pageRange[1]}.`);
  const missingPage = trimmed.match(/^الصفحة (\d+) ليست جاهزة بعد\.$/);
  if (missingPage) return value.replace(trimmed, `Page ${missingPage[1]} is not ready yet.`);
  const preparePage = trimmed.match(/^تعذر تجهيز الصفحة (\d+)\.$/);
  if (preparePage) return value.replace(trimmed, `Could not prepare page ${preparePage[1]}.`);
  const trashPages = trimmed.match(/^(\d+) صفحة · في سلة المحذوفات$/);
  if (trashPages) return value.replace(trimmed, `${trashPages[1]} pages · In trash`);
  const deleting = trimmed.match(/^حذف «(.+?)» نهائيًا؟ لا يمكن التراجع عن هذا الإجراء\.$/);
  if (deleting) return value.replace(trimmed, `Permanently delete “${deleting[1]}”? This cannot be undone.`);
  const opened = trimmed.match(/^فتح (كتاب PDF|الدفتر) (.+)$/);
  if (opened) return value.replace(trimmed, `Open ${opened[1] === "كتاب PDF" ? "PDF book" : "notebook"} ${opened[2]}`);
  const deleted = trimmed.match(/^حذف (.+)$/);
  if (deleted) return value.replace(trimmed, `Delete ${deleted[1]}`);
  const moreOptions = trimmed.match(/^خيارات إضافية لـ (.+)$/);
  if (moreOptions) return value.replace(trimmed, `More options for ${moreOptions[1]}`);
  const favoriteColor = trimmed.match(/^استخدم اللون المفضل (.+)$/);
  if (favoriteColor) return value.replace(trimmed, `Use favorite color ${favoriteColor[1]}`);
  const useColor = trimmed.match(/^استخدم (.+)$/);
  if (useColor) return value.replace(trimmed, `Use ${useColor[1]}`);
  const selectColor = trimmed.match(/^اختر (.+)$/);
  if (selectColor) return value.replace(trimmed, `Select ${selectColor[1]}`);
  return value;
}
const UI_PUNCTUATION_PATTERN = /\p{P}+/gu;
const originalUiTextNodes = new WeakMap<Node, { source: string; rendered: string }>();
const originalUiAttributes = new WeakMap<Element, Map<string, { source: string; rendered: string }>>();

function stripUiPunctuation(value: string) {
  // "&" is a word, not decoration: keep it readable as "and" before stripping.
  return value.replace(/\s&\s/g, " and ").replace(UI_PUNCTUATION_PATTERN, "").replace(/[ \t]{2,}/g, " ");
}

function isUserAuthoredOrDocumentText(element: Element) {
  return Boolean(element.closest(
    "input, textarea, [contenteditable=\"true\"], .editor-page-total, .zoom-percentage, .color-library-footer, .editor-paper, .editor-pages-scroll, .notebook-title-row strong, .notebook-details > strong, .editor-notebook-title h1, .cover-title, .notebook-cover, .welcome-art, code, pre"
  ));
}

function isApplicationUiText(element: Element) {
  return Boolean(element.closest("#root"));
}

function translateTextNode(node: Node, language: AppLanguage) {
  if (node.nodeType !== Node.TEXT_NODE) return;
  const parent = node.parentElement;
  if (!parent || parent.closest("script,style,svg,canvas,code,pre")) return;
  const oldValue = node.textContent || "";
  const previous = originalUiTextNodes.get(node);
  const sourceValue = previous && previous.rendered === oldValue ? previous.source : oldValue;
  let newValue = language === "ar" ? translateArabicText(sourceValue) : restoreEnglishText(sourceValue);
  if (isApplicationUiText(parent) && !isUserAuthoredOrDocumentText(parent)) {
    newValue = stripUiPunctuation(newValue);
  }
  originalUiTextNodes.set(node, { source: sourceValue, rendered: newValue });
  if (newValue !== oldValue) node.textContent = newValue;
}
function translateElementAttributes(element: Element, language: AppLanguage) {
  if (!(element instanceof HTMLElement)) return;
  for (const attr of ["placeholder", "title", "aria-label"]) {
    const value = element.getAttribute(attr);
    if (!value) continue;
    let attributeState = originalUiAttributes.get(element);
    if (!attributeState) {
      attributeState = new Map();
      originalUiAttributes.set(element, attributeState);
    }
    const previous = attributeState.get(attr);
    const sourceValue = previous && previous.rendered === value ? previous.source : value;
    let nextValue = language === "ar" ? translateArabicText(sourceValue) : restoreEnglishText(sourceValue);
    if ((attr === "placeholder" || attr === "title") && !isUserAuthoredOrDocumentText(element)) {
      nextValue = stripUiPunctuation(nextValue);
    }
    attributeState.set(attr, { source: sourceValue, rendered: nextValue });
    if (nextValue !== value) element.setAttribute(attr, nextValue);
  }
}
function applyArabicLocalization(language: AppLanguage, scope: Node = document.body, updateDirection = true) {
  if (updateDirection) {
    const root = document.documentElement;
    root.lang = language === "ar" ? "ar" : "en";
    root.dir = language === "ar" ? "rtl" : "ltr";
    document.body.lang = root.lang;
    document.body.dir = root.dir;
    root.dataset.language = language;
  }
  if (scope.nodeType === Node.TEXT_NODE) {
    translateTextNode(scope, language);
    return;
  }
  if (scope instanceof Element) translateElementAttributes(scope, language);
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) translateTextNode(node, language);
  if (scope instanceof Element) scope.querySelectorAll("[placeholder], [title], [aria-label]").forEach((element) => translateElementAttributes(element, language));
}


function loadSavedNotebooks(): Notebook[] {
  try {
    const raw = localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Notebook[];
    }
  } catch (error) {
    console.error("Could not load notebooks:", error);
  }
  return [];
}

function loadSavedTrash(): Notebook[] {
  try {
    const raw = localStorage.getItem(TRASH_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Notebook[];
    }
  } catch (error) {
    console.error("Could not load trash:", error);
  }
  return [];
}

function formatStorageSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const navigation = [
  { id: "library", label: "My Library", icon: LayoutDashboard },
  { id: "recent", label: "Recent", icon: Clock3 },
  { id: "favorites", label: "Favorites", icon: Star },
  { id: "trash", label: "Trash", icon: Trash2 },
] as const;

const coverOptions = [
  {
    id: "midnight",
    label: "Midnight",
    description: "Deep navy with a refined gold detail",
  },
  { id: "sage", label: "Sage Garden", description: "Soft botanical green" },
  { id: "terracotta", label: "Terracotta", description: "Warm earthy tones" },
  { id: "lavender", label: "Lavender", description: "Calm lilac and violet" },
  { id: "ocean", label: "Ocean", description: "Layered blue gradients" },
  { id: "rose", label: "Rose", description: "Elegant blush pink" },
  { id: "cream", label: "Linen", description: "Minimal warm paper texture" },
  {
    id: "forest",
    label: "Forest",
    description: "Dark green with a classic feel",
  },
  { id: "marble", label: "Marble", description: "Cool stone-inspired pattern" },
  { id: "sunset", label: "Sunset", description: "Amber and coral gradient" },
  { id: "mono", label: "Monochrome", description: "Modern black and white" },
  { id: "sky", label: "Sky", description: "Airy blue with a clean finish" },
];

const pageTemplateOptions: {
  id: PageTemplate;
  label: string;
  description: string;
}[] = [
  { id: "blank", label: "Blank", description: "A clean empty page" },
  { id: "ruled", label: "Ruled", description: "Classic writing lines" },
  {
    id: "narrow-ruled",
    label: "Narrow ruled",
    description: "Closer lines for compact notes",
  },
  { id: "grid", label: "Grid", description: "Even square grid" },
  { id: "dotted", label: "Dotted", description: "Flexible dot grid" },
  { id: "graph", label: "Graph", description: "Fine engineering grid" },
  { id: "cornell", label: "Cornell", description: "Notes, cues and summary" },
];

function NotebookCover({
  notebook,
  imageUrl,
}: {
  notebook: Notebook;
  imageUrl?: string;
}) {
  const legacyCoverMap: Record<string, string> = {
    blue: "ocean",
    purple: "lavender",
    peach: "terracotta",
    green: "sage",
    yellow: "sunset",
    pink: "rose",
  };
  const coverId =
    notebook.coverId || legacyCoverMap[notebook.color] || "midnight";
  return (
    <div
      className={`notebook-cover cover-${coverId} ${imageUrl ? "has-custom-image" : ""}`}
      style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}
    >
      {!imageUrl && (
        <div className="cover-art-shell">
          <div className="cover-spine" />
          <div className="cover-topline">
            {notebook.kind === "pdf"
              ? "READING EDITION"
              : "PERSONAL COLLECTION"}
          </div>
          <div
            className={`cover-main-title ${/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(notebook.title) ? "cover-main-title-arabic" : "cover-main-title-latin"}`}
            dir="auto"
            lang={
              /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(notebook.title)
                ? "ar"
                : "en"
            }
          >
            {notebook.title}
          </div>
          <div className="cover-ornament">
            <span />
            <i>✦</i>
            <span />
          </div>
          <div className="cover-bottomline">
            {notebook.kind === "pdf" ? "DIGITAL BOOK" : "NOTES & IDEAS"}
          </div>
        </div>
      )}
      {notebook.kind === "pdf" && <span className="pdf-badge">PDF</span>}
      <div className="cover-page-count">
        {notebook.pages} {notebook.pages === 1 ? "page" : "pages"}
      </div>
    </div>
  );
}

function App() {
  const [notebooks, setNotebooks] = useState<Notebook[]>(loadSavedNotebooks);
  const [storageUsage, setStorageUsage] = useState<number | null>(null);

  useEffect(() => {
    // Real usage from the browser, refreshed when the library changes.
    let cancelled = false;
    navigator.storage?.estimate?.().then((estimate) => {
      if (!cancelled && typeof estimate.usage === "number") setStorageUsage(estimate.usage);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [notebooks]);

  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);
  const [editorHasUnsavedChanges, setEditorHasUnsavedChanges] = useState(false);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const [exitPromptError, setExitPromptError] = useState<string | null>(null);
  const [isSavingBeforeExit, setIsSavingBeforeExit] = useState(false);
  const exitIntentRef = useRef<"library" | "window" | null>(null);
  const editorDirtyRef = useRef(false);
  const activeNotebookRef = useRef<Notebook | null>(null);
  activeNotebookRef.current = activeNotebook;
  const editorSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try { return localStorage.getItem(LANGUAGE_STORAGE_KEY) === "ar" ? "ar" : "en"; } catch { return "en"; }
  });

  useEffect(() => {
    applyArabicLocalization(language);
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch (error) { console.error("Could not save language preference:", error); }
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") applyArabicLocalization(language, record.target, false);
        else if (record.type === "attributes" && record.target instanceof Element) translateElementAttributes(record.target, language);
        else if (record.type === "childList") record.addedNodes.forEach((node) => applyArabicLocalization(language, node, false));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    return () => observer.disconnect();
  }, [language]);

  const [activeSection, setActiveSection] = useState<Section>("library");
  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [selectedCoverId, setSelectedCoverId] = useState("midnight");
  const [selectedPageTemplate, setSelectedPageTemplate] =
    useState<PageTemplate>("blank");
  const [trash, setTrash] = useState<Notebook[]>(loadSavedTrash);
  const [notebookToDelete, setNotebookToDelete] = useState<Notebook | null>(
    null,
  );
  const [isImportingPdf, setIsImportingPdf] = useState(false);
  const [storageProgress, setStorageProgress] = useState<{ title: string; detail: string; percent: number } | null>(null);
  const [showPdfCoverModal, setShowPdfCoverModal] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<{
    fileName: string;
    bytes: Uint8Array;
    pdfPath?: string;
  } | null>(null);
  const [pdfCoverMode, setPdfCoverMode] = useState<"preset" | "image">(
    "preset",
  );
  const [selectedPdfCover, setSelectedPdfCover] = useState("midnight");
  const [pendingCoverImage, setPendingCoverImage] = useState<File | null>(null);
  const [pendingCoverPreview, setPendingCoverPreview] = useState("");
  const [coverImageUrls, setCoverImageUrls] = useState<Record<number, string>>(
    {},
  );
  const [openDetailsMenuId, setOpenDetailsMenuId] = useState<number | null>(
    null,
  );
  const [renameTarget, setRenameTarget] = useState<Notebook | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [coverEditTarget, setCoverEditTarget] = useState<Notebook | null>(null);
  const [selectedEditCoverId, setSelectedEditCoverId] = useState("midnight");
  const [editCoverMode, setEditCoverMode] = useState<"preset" | "image">("preset");
  const [editCoverImage, setEditCoverImage] = useState<File | null>(null);
  const [editCoverPreview, setEditCoverPreview] = useState("");
  const skipNextNotebooksPersistRef = useRef(false);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverImageInputRef = useRef<HTMLInputElement | null>(null);
  const editCoverImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    editorDirtyRef.current = editorHasUnsavedChanges;
  }, [editorHasUnsavedChanges]);

  useEffect(() => {
    const handlePrepareClose = () => {
      if (activeNotebookRef.current && editorDirtyRef.current) {
        exitIntentRef.current = "window";
        setExitPromptError(null);
        setExitPromptOpen(true);
        return;
      }
      void flushOfflineDatabase()
        .then(() => window.goodnotes?.confirmClose?.(true))
        .catch((error: unknown) => {
          console.error("Could not finish saving before closing Goodnotes:", error);
          exitIntentRef.current = "window";
          setExitPromptError("Goodnotes could not verify that all changes reached local storage. Try saving again before closing.");
          setExitPromptOpen(true);
        });
    };
    window.addEventListener("goodnotes:prepare-close", handlePrepareClose);
    window.goodnotes?.reportReady?.();
    return () => window.removeEventListener("goodnotes:prepare-close", handlePrepareClose);
  }, []);

  function requestBackToLibrary() {
    if (activeNotebookRef.current && editorDirtyRef.current) {
      exitIntentRef.current = "library";
      setExitPromptError(null);
      setExitPromptOpen(true);
      return;
    }
    editorDirtyRef.current = false;
    setEditorHasUnsavedChanges(false);
    editorSaveRef.current = null;
    // Returning from an opened item always returns to the normal library,
    // never to the transient search-results view that launched it.
    setSearch("");
    setActiveSection("library");
    setActiveNotebook(null);
  }

  function cancelExitPrompt() {
    const intent = exitIntentRef.current;
    exitIntentRef.current = null;
    setExitPromptOpen(false);
    setExitPromptError(null);
    if (intent === "window") window.goodnotes?.confirmClose?.(false);
  }

  async function saveAndExit() {
    if (isSavingBeforeExit) return;
    setIsSavingBeforeExit(true);
    setExitPromptError(null);
    try {
      if (editorDirtyRef.current) {
        const save = editorSaveRef.current;
        if (!save) throw new Error("The notebook save service is not ready yet.");
        const saved = await save();
        if (!saved) throw new Error("Goodnotes could not confirm that the latest notebook changes were saved.");
      }
      await flushOfflineDatabase();
      const intent = exitIntentRef.current;
      exitIntentRef.current = null;
      setExitPromptOpen(false);
      setEditorHasUnsavedChanges(false);
      editorDirtyRef.current = false;
      editorSaveRef.current = null;
      if (intent === "window") {
        window.goodnotes?.confirmClose?.(true);
      } else {
        setSearch("");
        setActiveSection("library");
        setActiveNotebook(null);
      }
    } catch (error) {
      console.error("Save before exit failed:", error);
      setExitPromptError(error instanceof Error ? error.message : "Could not save your changes. Please try again.");
    } finally {
      setIsSavingBeforeExit(false);
    }
  }

  const exitConfirmation = exitPromptOpen ? (
    <div className="modal-overlay exit-confirm-overlay">
      <div className="create-modal exit-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="exit-confirm-title">
        <div className="exit-confirm-icon"><Save size={24} /></div>
        <div className="exit-confirm-copy">
          <h2 id="exit-confirm-title">Save before leaving?</h2>
          <p>Your latest changes have not been saved yet. Would you like to save them before leaving this page?</p>
        </div>
        {exitPromptError && <p className="exit-confirm-error" role="alert">{exitPromptError}</p>}
        <div className="modal-actions">
          <button className="cancel-button" type="button" onClick={cancelExitPrompt} disabled={isSavingBeforeExit}>Cancel</button>
          <button className="confirm-button" type="button" onClick={() => void saveAndExit()} disabled={isSavingBeforeExit}>
            {isSavingBeforeExit ? <><span className="exit-confirm-button-spinner" /> Saving…</> : <><CheckCircle2 size={16} /> Save and exit</>}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.theme = theme;
    window.goodnotes?.setWindowTheme?.(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.error("Could not save theme preference:", error);
    }
  }, [theme]);

  useEffect(() => {
    if (skipNextNotebooksPersistRef.current) {
      skipNextNotebooksPersistRef.current = false;
      return;
    }
    try {
      localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(notebooks));
    } catch (error) {
      console.error("Could not persist notebooks:", error);
    }
  }, [notebooks]);

  useEffect(() => {
    try {
      localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(trash));
    } catch (error) {
      console.error("Could not persist trash:", error);
    }
  }, [trash]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    async function loadImages() {
      const entries = await Promise.all(
        [...notebooks, ...trash]
          .filter((item) => item.coverImage)
          .map(async (item) => {
            try {
              const blob = await loadCoverImage(item.id);
              if (!blob) return null;
              const url = URL.createObjectURL(blob);
              createdUrls.push(url);
              return [item.id, url] as const;
            } catch (error) {
              console.error("Could not load a notebook cover image:", error);
              return null;
            }
          }),
      );
      if (!cancelled) {
        setCoverImageUrls(
          Object.fromEntries(
            entries.filter(
              (entry): entry is readonly [number, string] => entry !== null,
            ),
          ),
        );
      } else {
        createdUrls.forEach(URL.revokeObjectURL);
      }
    }
    void loadImages();
    return () => {
      cancelled = true;
      createdUrls.forEach(URL.revokeObjectURL);
    };
  }, [notebooks, trash]);

  useEffect(() => {
    return () => {
      if (pendingCoverPreview) URL.revokeObjectURL(pendingCoverPreview);
    };
  }, [pendingCoverPreview]);

  const visibleNotebooks = useMemo(() => {
    let result = [...notebooks];

    if (!search.trim() && activeSection === "favorites") {
      result = result.filter((notebook) => notebook.favorite);
    }

    if (!search.trim() && activeSection === "recent") {
      result = result.slice().reverse();
    }

    if (search.trim()) {
      result = result.filter((notebook) =>
        notebook.title.toLowerCase().includes(search.toLowerCase()),
      );
    }

    return result;
  }, [notebooks, activeSection, search]);

  async function createNotebook() {
    if (!newTitle.trim() || storageProgress) return;

    const notebook: Notebook = {
      id: Date.now(),
      title: newTitle.trim(),
      category: "Personal",
      updated: "Just now",
      pages: 1,
      color: "blue",
      coverId: selectedCoverId,
      favorite: false,
      kind: "notebook",
    };

    setStorageProgress({ title: "Creating notebook", detail: "Saving notebook data to this device…", percent: 10 });
    try {
      localStorage.setItem(
        `goodnotes-page-templates-${notebook.id}`,
        JSON.stringify([selectedPageTemplate]),
      );
      localStorage.setItem(`goodnotes-notebook-${notebook.id}`, JSON.stringify([""]));
      localStorage.setItem(`goodnotes-drawings-${notebook.id}`, JSON.stringify([]));
      localStorage.setItem(`goodnotes-text-${notebook.id}`, JSON.stringify([]));
      const nextNotebooks = [notebook, ...notebooks];
      localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(nextNotebooks));
      setStorageProgress({ title: "Creating notebook", detail: "Finishing database transactions…", percent: 55 });
      await flushOfflineDatabase((percent) => {
        setStorageProgress({ title: "Creating notebook", detail: "Confirming saved data…", percent: 55 + Math.round(percent * 0.38) });
      });
      skipNextNotebooksPersistRef.current = true;
      setNotebooks(nextNotebooks);
      setStorageProgress({ title: "Creating notebook", detail: "Finalizing the library entry…", percent: 96 });
      setNewTitle("");
      setSelectedPageTemplate("blank");
      setSelectedCoverId("midnight");
      setShowCreateModal(false);
      setActiveSection("library");
      setSearch("");
      setStorageProgress({ title: "Notebook saved", detail: "Your notebook is safely stored on this device.", percent: 100 });
      window.setTimeout(() => setStorageProgress(null), 700);
    } catch (error) {
      console.error("Could not create notebook:", error);
      setStorageProgress(null);
      window.alert(language === "ar" ? translateArabicText("The notebook could not be saved to the database. Please try again.") : "The notebook could not be saved to the database. Please try again.");
    }
  }

  async function finalizePdfImport(
    fileName: string,
    bytes: Uint8Array,
    pdfPath?: string,
    coverId = selectedPdfCover,
    coverImage?: File | null,
  ) {
    const id = Date.now();
    let pdfSaved = false;
    let coverSaved = false;
    let libraryMetadataQueued = false;
    try {
      setStorageProgress({ title: "Importing PDF", detail: "Preparing local database storage…", percent: 5 });
      await savePdfBytes(id, bytes, (percentage) => {
        setStorageProgress({ title: "Importing PDF", detail: "Writing PDF data in verified chunks…", percent: 8 + Math.round(percentage * 0.52) });
      });
      pdfSaved = true;
      setStorageProgress({ title: "Importing PDF", detail: "PDF data stored. Saving book details…", percent: 62 });
      if (coverImage) {
        await saveCoverImage(id, coverImage);
        coverSaved = true;
      }

      const newPdfBook: Notebook = {
        id,
        title: fileName || "Imported PDF",
        category: "PDF Book",
        updated: "Just now",
        pages: 1,
        color: "blue",
        coverId,
        coverImage: Boolean(coverImage),
        favorite: false,
        kind: "pdf",
        pdfPath,
      };

      const nextNotebooks = [newPdfBook, ...notebooks];
      localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(nextNotebooks));
      libraryMetadataQueued = true;
      setStorageProgress({ title: "Importing PDF", detail: "Verifying all database transactions…", percent: 76 });
      await flushOfflineDatabase((percent) => {
        setStorageProgress({ title: "Importing PDF", detail: "Waiting for durable database confirmation…", percent: 76 + Math.round(percent * 0.18) });
      });
      skipNextNotebooksPersistRef.current = true;
      setNotebooks(nextNotebooks);
      setStorageProgress({ title: "Importing PDF", detail: "Finalizing the book in your library…", percent: 96 });
      setActiveSection("library");
      setSearch("");
      setStorageProgress({ title: "PDF saved", detail: "The book is stored and ready to open.", percent: 100 });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
      setActiveNotebook(newPdfBook);
    } catch (error) {
      // Roll back the library entry and binary data if any stage failed. The
      // user must never see a book card for a PDF that was not fully stored.
      let rollbackConfirmed = !libraryMetadataQueued;
      if (libraryMetadataQueued) {
        skipNextNotebooksPersistRef.current = true;
        setNotebooks(notebooks);
        try {
          localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(notebooks));
          await flushOfflineDatabase();
          rollbackConfirmed = true;
        } catch (rollbackError) {
          console.error("Could not roll back PDF library metadata:", rollbackError);
        }
      }
      // If rollback cannot be confirmed, retain the PDF bytes so a possibly
      // committed library card never points to a missing document.
      if (pdfSaved && rollbackConfirmed) await deletePdfBytes(id);
      if (coverSaved && rollbackConfirmed) await deleteCoverImage(id);
      throw error;
    }
  }

  async function handleImportPdfClick() {
    if (isImportingPdf) return;

    if (window.goodnotes?.openPdfDialog) {
      try {
        setIsImportingPdf(true);
        const result = await window.goodnotes.openPdfDialog();
        if (result && result.data) {
          setPendingPdf({
            fileName: result.fileName,
            bytes: new Uint8Array(result.data),
            pdfPath: result.filePath,
          });
          setPdfCoverMode("preset");
          setSelectedPdfCover("midnight");
          setPendingCoverImage(null);
          setPendingCoverPreview("");
          setShowPdfCoverModal(true);
        }
      } catch (error) {
        console.error("Failed to import PDF via Electron dialog:", error);
      } finally {
        setIsImportingPdf(false);
      }
      return;
    }

    pdfFileInputRef.current?.click();
  }

  async function handleBrowserPdfChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      setIsImportingPdf(true);
      const buffer = await file.arrayBuffer();
      const cleanName = file.name.replace(/\.pdf$/i, "");
      setPendingPdf({ fileName: cleanName, bytes: new Uint8Array(buffer) });
      setPdfCoverMode("preset");
      setSelectedPdfCover("midnight");
      setPendingCoverImage(null);
      setPendingCoverPreview("");
      setShowPdfCoverModal(true);
    } catch (error) {
      console.error("Failed to import PDF file:", error);
    } finally {
      setIsImportingPdf(false);
    }
  }

  function handleCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const supportedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/bmp",
      "image/avif",
    ];
    if (!supportedTypes.includes(file.type)) {
      window.alert(language === "ar" ? translateArabicText("Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.") : "Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.");
      return;
    }
    if (pendingCoverPreview) URL.revokeObjectURL(pendingCoverPreview);
    setPendingCoverImage(file);
    setPendingCoverPreview(URL.createObjectURL(file));
    setPdfCoverMode("image");
  }

  async function confirmPdfImport() {
    if (!pendingPdf || (pdfCoverMode === "image" && !pendingCoverImage)) return;
    try {
      setIsImportingPdf(true);
      await finalizePdfImport(
        pendingPdf.fileName,
        pendingPdf.bytes,
        pendingPdf.pdfPath,
        selectedPdfCover,
        pdfCoverMode === "image" ? pendingCoverImage : null,
      );
      setPendingPdf(null);
      setPendingCoverImage(null);
      setPendingCoverPreview("");
      setShowPdfCoverModal(false);
      window.setTimeout(() => setStorageProgress(null), 900);
    } catch (error) {
      console.error("Failed to finish PDF import:", error);
      setStorageProgress(null);
      window.alert(language === "ar" ? translateArabicText("The PDF could not be imported. Please try again.") : "The PDF could not be imported. Please try again.");
    } finally {
      setIsImportingPdf(false);
    }
  }

  function updateNotebookPageCount(notebookId: number, count: number) {
    setNotebooks((current) => {
      // Same count: return the same array so React does not re-render and
      // re-trigger the editor's page-count effect in an endless loop.
      if (current.some((notebook) => notebook.id === notebookId && notebook.pages === count) || !current.some((notebook) => notebook.id === notebookId)) return current;
      return current.map((notebook) =>
        notebook.id === notebookId ? { ...notebook, pages: count } : notebook,
      );
    });
  }

  function toggleFavorite(id: number) {
    setNotebooks((current) =>
      current.map((notebook) =>
        notebook.id === id
          ? { ...notebook, favorite: !notebook.favorite }
          : notebook,
      ),
    );
  }

  function openCoverEditor(notebook: Notebook) {
    setOpenDetailsMenuId(null);
    setCoverEditTarget(notebook);
    const legacyCoverMap: Record<string, string> = {
      blue: "ocean",
      purple: "lavender",
      peach: "terracotta",
      green: "sage",
      yellow: "sunset",
      pink: "rose",
    };
    setSelectedEditCoverId(notebook.coverId || legacyCoverMap[notebook.color] || "midnight");
    setEditCoverMode(notebook.kind === "pdf" && notebook.coverImage ? "image" : "preset");
    setEditCoverImage(null);
    setEditCoverPreview(notebook.coverImage ? coverImageUrls[notebook.id] || "" : "");
  }

  function handleEditCoverImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const supportedTypes = [
      "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif",
    ];
    if (!supportedTypes.includes(file.type)) {
      window.alert(language === "ar" ? translateArabicText("Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.") : "Please choose a JPG, PNG, WEBP, GIF, BMP or AVIF image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      window.alert(language === "ar" ? translateArabicText("Please choose an image smaller than 15 MB.") : "Please choose an image smaller than 15 MB.");
      return;
    }
    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
    setEditCoverImage(file);
    setEditCoverPreview(URL.createObjectURL(file));
    setEditCoverMode("image");
  }

  function closeCoverEditor() {
    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
    setCoverEditTarget(null);
    setEditCoverImage(null);
    setEditCoverPreview("");
    setEditCoverMode("preset");
  }

  async function saveEditedCover() {
    if (!coverEditTarget) return;
    const target = coverEditTarget;
    try {
      let hasCustomImage = Boolean(target.coverImage);
      if (target.kind === "pdf" && editCoverMode === "image") {
        if (editCoverImage) {
          await saveCoverImage(target.id, editCoverImage);
          hasCustomImage = true;
        }
      } else {
        if (hasCustomImage) await deleteCoverImage(target.id);
        hasCustomImage = false;
      }

      const updated = {
        ...target,
        coverId: selectedEditCoverId,
        coverImage: hasCustomImage,
        updated: "Cover updated just now",
      };
      setNotebooks((current) => current.map((item) => item.id === target.id ? updated : item));
      setTrash((current) => current.map((item) => item.id === target.id ? updated : item));
      closeCoverEditor();
    } catch (error) {
      console.error("Could not update the cover:", error);
      window.alert(language === "ar" ? translateArabicText("The cover could not be saved. Your existing cover has been kept.") : "The cover could not be saved. Your existing cover has been kept.");
    }
  }

  function openRenameDialog(notebook: Notebook) {
    setOpenDetailsMenuId(null);
    setRenameTarget(notebook);
    setRenameValue(notebook.title);
  }

  function saveNotebookRename() {
    if (!renameTarget) return;
    const nextTitle = renameValue.trim();
    if (!nextTitle) return;

    setNotebooks((current) =>
      current.map((item) =>
        item.id === renameTarget.id ? { ...item, title: nextTitle } : item,
      ),
    );
    setRenameTarget(null);
    setRenameValue("");
  }

  function cancelNotebookRename() {
    setRenameTarget(null);
    setRenameValue("");
  }

  function confirmDeleteNotebook() {
    if (!notebookToDelete) return;

    setTrash((current) => [notebookToDelete, ...current]);
    setNotebooks((current) =>
      current.filter((item) => item.id !== notebookToDelete.id),
    );
    setNotebookToDelete(null);
  }

  function restoreFromTrash(item: Notebook) {
    // Restore the exact same notebook ID so its pages, drawings, PDF bytes,
    // cover image and reading position remain attached to the restored item.
    setNotebooks((current) => {
      if (current.some((entry) => entry.id === item.id)) return current;
      return [{ ...item, updated: "Restored just now" }, ...current];
    });
    setTrash((current) => current.filter((entry) => entry.id !== item.id));
    setActiveSection("library");
    setSearch("");
  }

  async function permanentlyDeleteFromTrash(item: Notebook) {
    setTrash((current) => current.filter((entry) => entry.id !== item.id));
    if (item.kind === "pdf") {
      await deletePdfBytes(item.id);
    }
    await deleteCoverImage(item.id);
    try {
      localStorage.removeItem(`goodnotes-notebook-${item.id}`);
      localStorage.removeItem(`goodnotes-drawings-${item.id}`);
      localStorage.removeItem(`goodnotes-text-${item.id}`);
      localStorage.removeItem(`goodnotes-page-templates-${item.id}`);
      localStorage.removeItem(`goodnotes-pdf-bookmarks-${item.id}`);
      localStorage.removeItem(`goodnotes-pdf-notes-${item.id}`);
    } catch {
      // Ignore storage errors on cleanup
    }
  }

  if (activeNotebook) {
    return (
      <>
        <NotebookEditor
          notebookId={activeNotebook.id}
          title={activeNotebook.title}
          isPdf={activeNotebook.kind === "pdf"}
          pdfPath={activeNotebook.pdfPath}
          onBack={requestBackToLibrary}
          theme={theme}
          language={language}
          onDirtyChange={(dirty) => {
            editorDirtyRef.current = dirty;
            setEditorHasUnsavedChanges(dirty);
          }}
          onSaveHandlerChange={(handler) => { editorSaveRef.current = handler; }}
          onPageCountChange={(count) =>
            updateNotebookPageCount(activeNotebook.id, count)
          }
        />
        {exitConfirmation}
      </>
    );
  }

  const pageTitle =
    activeSection === "library"
      ? "My Library"
      : activeSection === "recent"
        ? "Recent"
        : activeSection === "favorites"
          ? "Favorites"
          : activeSection === "trash"
            ? "Trash"
            : "Settings";

  return (
    <div className={`app-shell ${search.trim() ? "search-active" : ""}`} dir={language === "ar" ? "rtl" : "ltr"} lang={language}>
      <input
        ref={pdfFileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: "none" }}
        onChange={handleBrowserPdfChange}
      />

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <BookOpen size={23} strokeWidth={2.2} />
          </div>
          <span>Goodnotes</span>
          <span className="brand-dot">.</span>
        </div>

        <button
          className="sidebar-create-button"
          onClick={() => setShowCreateModal(true)}
        >
          <Plus size={18} />
          <span>New notebook</span>
        </button>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;

            return (
              <button
                key={item.id}
                className={`nav-item ${active ? "active" : ""}`}
                onClick={() => setActiveSection(item.id)}
              >
                <Icon size={19} strokeWidth={1.9} />
                <span>{item.label}</span>
                {item.id === "favorites" && (
                  <span className="nav-count">
                    {notebooks.filter((n) => n.favorite).length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          {storageUsage !== null && (
            <div className="storage-card">
              <div className="storage-heading">
                <span>Storage</span>
                <span>{formatStorageSize(storageUsage)}</span>
              </div>
              <p>On this device</p>
            </div>
          )}

          <button
            className={`nav-item ${activeSection === "settings" ? "active" : ""}`}
            onClick={() => setActiveSection("settings")}
          >
            <Settings size={19} strokeWidth={1.9} />
            <span>Settings</span>
          </button>

        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{pageTitle}</strong>
          </div>

          <div className="topbar-actions">
            <div className="search-box">
              <Search size={17} />
              <input
                type="text"
                placeholder="Search notebooks & PDFs"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <kbd>⌘ K</kbd>
            </div>

            <button
              className="top-import-pdf-button"
              onClick={handleImportPdfClick}
              disabled={isImportingPdf}
              title="Import a PDF book from your device"
            >
              <FileUp size={17} />
              <span>{isImportingPdf ? "Importing..." : "Import PDF"}</span>
            </button>
          </div>
        </header>

        {activeSection === "settings" && !search.trim() ? (
          <section className="settings-content">
            <h1>Settings</h1>
            <p className="section-description">
              Manage your workspace and application preferences.
            </p>
            <div className="settings-panel">
              <div className="settings-row language-settings-row">
                <div className="settings-row-copy">
                  <strong>Language</strong>
                  <p>Choose the application language.</p>
                </div>
                <div className="theme-choice-group" role="group" aria-label="Language">
                  <button type="button" className={`theme-choice ${language === "en" ? "active" : ""}`} aria-pressed={language === "en"} onClick={() => setLanguage("en")}>English</button>
                  <button type="button" className={`theme-choice ${language === "ar" ? "active" : ""}`} aria-pressed={language === "ar"} onClick={() => setLanguage("ar")}>العربية</button>
                </div>
              </div>
              <div className="settings-row appearance-settings-row">
                <div className="settings-row-copy">
                  <strong>Appearance</strong>
                  <p>Choose the look of the entire application.</p>
                </div>
                <div
                  className="theme-choice-group"
                  role="group"
                  aria-label="Application theme"
                >
                  <button
                    type="button"
                    className={`theme-choice ${theme === "light" ? "active" : ""}`}
                    aria-pressed={theme === "light"}
                    onClick={() => setTheme("light")}
                  >
                    <Sun size={16} />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-choice ${theme === "dark" ? "active" : ""}`}
                    aria-pressed={theme === "dark"}
                    onClick={() => setTheme("dark")}
                  >
                    <Moon size={16} />
                    <span>Dark</span>
                  </button>
                </div>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Application</strong>
                  <p>Goodnotes desktop application</p>
                </div>
                <span className="settings-value">Version 1.0.0</span>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Workspace</strong>
                  <p>Your personal notebook and PDF library</p>
                </div>
                <span className="settings-value">Local</span>
              </div>
            </div>
          </section>
        ) : activeSection === "trash" && !search.trim() ? (
          <section className="settings-content">
            <h1>Trash</h1>
            <p className="section-description">
              Deleted notebooks and PDF books will appear here.
            </p>
            {trash.length === 0 ? (
              <div className="empty-state">
                <Trash2 size={32} />
                <strong>Your trash is empty</strong>
                <span>Deleted items will appear here.</span>
              </div>
            ) : (
              <div className="notebook-grid">
                {trash.map((notebook) => (
                  <div className="notebook-card" key={notebook.id}>
                    <div className="trash-cover-wrap">
                      <NotebookCover
                        notebook={notebook}
                        imageUrl={coverImageUrls[notebook.id]}
                      />
                    </div>
                    <div className="notebook-details trash-notebook-details">
                      <strong>{notebook.title}</strong>
                      <span>{notebook.pages} pages · In trash</span>
                      <div className="trash-card-actions">
                        <button
                          type="button"
                          className="trash-restore-button"
                          onClick={() => restoreFromTrash(notebook)}
                          title="Restore this notebook"
                        >
                          <RotateCcw size={14} />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          className="trash-permanent-delete-button"
                          onClick={() => {
                            if (window.confirm(language === "ar" ? translateArabicText(`Permanently delete “${notebook.title}”? This cannot be undone.`) : `Permanently delete “${notebook.title}”? This cannot be undone.`)) {
                              void permanentlyDeleteFromTrash(notebook);
                            }
                          }}
                          title="Delete permanently"
                        >
                          <Trash2 size={14} />
                          <span>Delete forever</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="library-section">
              <div className="section-header">
                <div>
                  <h2>
                    {activeSection === "favorites"
                      ? "Your favorites"
                      : activeSection === "recent"
                        ? "Recently viewed"
                        : "Your notebooks & books"}
                  </h2>
                  <p>
                    {visibleNotebooks.length}{" "}
                    {visibleNotebooks.length === 1 ? "item" : "items"}
                  </p>
                </div>

                <div className="view-controls">
                  <button className="view-button selected" title="Grid view">
                    <Grid2X2 size={18} />
                  </button>
                </div>
              </div>

              {visibleNotebooks.length === 0 ? (
                <div className="empty-state">
                  <BookOpen size={34} />
                  <strong>No items found</strong>
                  <span>
                    {search.trim() ? "Try another title" : "Create a notebook or import a PDF book"}
                  </span>
                </div>
              ) : (
                <div className="notebook-grid">
                  {visibleNotebooks.map((notebook) => {
                    const isPdfItem = notebook.kind === "pdf";

                    return (
                      <article
                        className="notebook-card"
                        key={notebook.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveNotebook(notebook)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setActiveNotebook(notebook);
                          }
                        }}
                        aria-label={`Open ${isPdfItem ? "PDF book" : "notebook"} ${notebook.title}`}
                      >
                        <div className="library-cover-wrap">
                          <NotebookCover
                            notebook={notebook}
                            imageUrl={coverImageUrls[notebook.id]}
                          />
                          <button
                            className={`favorite-button ${notebook.favorite ? "is-favorite" : ""}`}
                            title={
                              notebook.favorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleFavorite(notebook.id);
                            }}
                            aria-label={
                              notebook.favorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                            }
                          >
                            <Star
                              size={17}
                              fill={notebook.favorite ? "currentColor" : "none"}
                            />
                          </button>
                          <button
                            className="cover-delete-button"
                            title="Move to trash"
                            aria-label={`Delete ${notebook.title}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setNotebookToDelete(notebook);
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className="notebook-details">
                          <div className="notebook-title-row">
                            <strong>{notebook.title}</strong>
                            <div
                              className="details-menu-wrap"
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="details-menu-button"
                                title="More options"
                                aria-label={`More options for ${notebook.title}`}
                                aria-haspopup="menu"
                                aria-expanded={
                                  openDetailsMenuId === notebook.id
                                }
                                onClick={() =>
                                  setOpenDetailsMenuId((current) =>
                                    current === notebook.id
                                      ? null
                                      : notebook.id,
                                  )
                                }
                              >
                                <MoreHorizontal size={19} />
                              </button>
                              {openDetailsMenuId === notebook.id && (
                                <div
                                  className="notebook-context-menu"
                                  role="menu"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openCoverEditor(notebook)}
                                  >
                                    Change cover
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => openRenameDialog(notebook)}
                                  >
                                    Rename
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="notebook-meta">
                            <span>
                              {isPdfItem ? "PDF Document" : notebook.category}
                            </span>
                            <span className="meta-dot">·</span>
                            <span>{notebook.updated}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  <button
                    className="add-notebook-card"
                    onClick={() => setShowCreateModal(true)}
                  >
                    <div className="add-icon">
                      <Plus size={23} />
                    </div>
                    <strong>Create new notebook</strong>
                    <span>Start with a blank page</span>
                  </button>

                  <button
                    className="add-notebook-card"
                    onClick={handleImportPdfClick}
                    disabled={isImportingPdf}
                  >
                    <div className="add-icon pdf-add-icon">
                      <FileUp size={23} />
                    </div>
                    <strong>Import PDF book</strong>
                    <span>Write &amp; highlight on any PDF</span>
                  </button>
                </div>
              )}
            </section>

          </>
        )}
      </main>

      {showCreateModal && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowCreateModal(false);
            }
          }}
        >
          <div className="create-modal">
            <div className="modal-heading">
              <div>
                <h2>Create a notebook</h2>
              </div>
              <button
                className="modal-close"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <label className="field-label" htmlFor="notebook-title">
              Notebook name
            </label>
            <input
              id="notebook-title"
              className="modal-input"
              placeholder="e.g. My new ideas"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") createNotebook();
              }}
              autoFocus
            />

            <label className="field-label">Choose a page template</label>
            <div className="page-template-options">
              {pageTemplateOptions.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`page-template-option ${selectedPageTemplate === template.id ? "chosen" : ""}`}
                  onClick={() => setSelectedPageTemplate(template.id)}
                  aria-pressed={selectedPageTemplate === template.id}
                >
                  <span
                    className={`page-template-preview template-${template.id}`}
                    aria-hidden="true"
                  >
                    {template.id === "cornell" && (
                      <span className="cornell-preview-divider" />
                    )}
                  </span>
                  <span className="page-template-option-copy">
                    <strong>{template.label}</strong>
                    <small>{template.description}</small>
                  </span>
                  <span className="page-template-check">✓</span>
                </button>
              ))}
            </div>

            <label className="field-label">Choose your notebook cover</label>
            <div className="cover-picker-grid">
              {coverOptions.map((cover) => (
                <button
                  key={cover.id}
                  type="button"
                  className={`cover-picker-option ${selectedCoverId === cover.id ? "chosen" : ""}`}
                  onClick={() => setSelectedCoverId(cover.id)}
                  aria-pressed={selectedCoverId === cover.id}
                >
                  <span className={`cover-picker-preview cover-${cover.id}`}>
                    <span className="cover-picker-spine" />
                  </span>
                  <span className="cover-picker-label">{cover.label}</span>
                  <span className="cover-picker-check">✓</span>
                </button>
              ))}
            </div>

            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => setShowCreateModal(false)}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                onClick={createNotebook}
                disabled={!newTitle.trim()}
              >
                <Plus size={17} />
                Create notebook
              </button>
            </div>
          </div>
        </div>
      )}

      {showPdfCoverModal && pendingPdf && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isImportingPdf) {
              setShowPdfCoverModal(false);
              setPendingPdf(null);
              setPendingCoverImage(null);
              setPendingCoverPreview("");
            }
          }}
        >
          <div className="create-modal pdf-cover-modal">
            <div className="modal-heading">
              <div>
                <h2>Choose a PDF cover</h2>
                <p className="modal-subtitle">{pendingPdf.fileName}</p>
              </div>
              <button
                className="modal-close"
                onClick={() => {
                  if (!isImportingPdf) {
                    setShowPdfCoverModal(false);
                    setPendingPdf(null);
                    setPendingCoverImage(null);
                    setPendingCoverPreview("");
                  }
                }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="pdf-cover-mode-tabs">
              <button
                className={pdfCoverMode === "preset" ? "active" : ""}
                onClick={() => setPdfCoverMode("preset")}
                type="button"
              >
                <BookOpen size={17} /> Choose a design
              </button>
              <button
                className={pdfCoverMode === "image" ? "active" : ""}
                onClick={() => {
                  if (pendingCoverImage) setPdfCoverMode("image");
                  else coverImageInputRef.current?.click();
                }}
                type="button"
              >
                <FileUp size={17} /> Upload cover image
              </button>
            </div>

            {pdfCoverMode === "preset" ? (
              <div className="cover-picker-grid pdf-cover-picker-grid">
                {coverOptions.map((cover) => (
                  <button
                    key={cover.id}
                    type="button"
                    className={`cover-picker-option ${selectedPdfCover === cover.id ? "chosen" : ""}`}
                    onClick={() => setSelectedPdfCover(cover.id)}
                    aria-pressed={selectedPdfCover === cover.id}
                  >
                    <span className={`cover-picker-preview cover-${cover.id}`}>
                      <span className="cover-picker-spine" />
                    </span>
                    <span className="cover-picker-label">{cover.label}</span>
                    <span className="cover-picker-check">✓</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="custom-cover-upload-area">
                {pendingCoverPreview ? (
                  <img
                    src={pendingCoverPreview}
                    alt="Selected PDF cover preview"
                  />
                ) : (
                  <div className="custom-cover-placeholder">
                    <FileUp size={30} />
                    <strong>Choose an image from your device</strong>
                    <span>JPG, PNG, WEBP, GIF, BMP or AVIF</span>
                  </div>
                )}
                <button
                  className="choose-cover-image-button"
                  type="button"
                  onClick={() => coverImageInputRef.current?.click()}
                >
                  <FileUp size={16} />{" "}
                  {pendingCoverImage ? "Change image" : "Browse images"}
                </button>
              </div>
            )}

            <input
              ref={coverImageInputRef}
              className="visually-hidden-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
              onChange={handleCoverImageChange}
            />
            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => {
                  setShowPdfCoverModal(false);
                  setPendingPdf(null);
                  setPendingCoverImage(null);
                  setPendingCoverPreview("");
                }}
                disabled={isImportingPdf}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                onClick={confirmPdfImport}
                disabled={
                  isImportingPdf ||
                  (pdfCoverMode === "image" && !pendingCoverImage)
                }
              >
                <Plus size={17} />{" "}
                {isImportingPdf ? "Importing..." : "Import PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      {storageProgress && (
        <div className="storage-progress-overlay" role="status" aria-live="polite">
          <div className="storage-progress-dialog">
            <div className="storage-progress-icon"><span className="storage-progress-spinner" /></div>
            <h2>{storageProgress.title}</h2>
            <p>{storageProgress.detail}</p>
            <div className="storage-progress-track">
              <div className="storage-progress-fill" style={{ width: `${storageProgress.percent}%` }} />
            </div>
            <div className="storage-progress-meta">
              <span>{storageProgress.percent >= 100 ? "Completed" : "Saving to database"}</span>
              <strong>{storageProgress.percent}%</strong>
            </div>
          </div>
        </div>
      )}

      {coverEditTarget && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCoverEditor();
          }}
        >
          <div className="create-modal pdf-cover-modal cover-edit-modal">
            <div className="modal-heading">
              <div>
                <h2>Change {coverEditTarget.kind === "pdf" ? "book" : "notebook"} cover</h2>
                <p className="modal-subtitle">{coverEditTarget.title}</p>
              </div>
              <button className="modal-close" type="button" onClick={closeCoverEditor} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            {coverEditTarget.kind === "pdf" && (
              <div className="pdf-cover-mode-tabs">
                <button
                  type="button"
                  className={editCoverMode === "preset" ? "active" : ""}
                  onClick={() => {
                    setEditCoverMode("preset");
                    if (editCoverImage && editCoverPreview.startsWith("blob:")) URL.revokeObjectURL(editCoverPreview);
                    setEditCoverImage(null);
                    setEditCoverPreview("");
                  }}
                >
                  <BookOpen size={17} /> Choose a design
                </button>
                <button
                  type="button"
                  className={editCoverMode === "image" ? "active" : ""}
                  onClick={() => {
                    setEditCoverMode("image");
                    if (!editCoverPreview && coverImageUrls[coverEditTarget.id]) {
                      setEditCoverPreview(coverImageUrls[coverEditTarget.id]);
                    }
                    if (!editCoverImage) editCoverImageInputRef.current?.click();
                  }}
                >
                  <FileUp size={17} /> Upload image
                </button>
              </div>
            )}

            {editCoverMode === "preset" ? (
              <div className="cover-picker-grid pdf-cover-picker-grid">
                {coverOptions.map((cover) => (
                  <button
                    key={cover.id}
                    type="button"
                    className={`cover-picker-option ${selectedEditCoverId === cover.id ? "chosen" : ""}`}
                    onClick={() => setSelectedEditCoverId(cover.id)}
                    aria-pressed={selectedEditCoverId === cover.id}
                  >
                    <span className={`cover-picker-preview cover-${cover.id}`}>
                      <span className="cover-picker-spine" />
                    </span>
                    <span className="cover-picker-label">{cover.label}</span>
                    <span className="cover-picker-check">✓</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="custom-cover-upload-area">
                {editCoverPreview ? (
                  <img src={editCoverPreview} alt="Current or selected PDF cover" />
                ) : (
                  <div className="custom-cover-placeholder">
                    <FileUp size={30} />
                    <strong>Choose an image from your device</strong>
                    <span>JPG, PNG, WEBP, GIF, BMP or AVIF · up to 15 MB</span>
                  </div>
                )}
                <button
                  className="choose-cover-image-button"
                  type="button"
                  onClick={() => editCoverImageInputRef.current?.click()}
                >
                  <FileUp size={16} /> {editCoverImage ? "Replace image" : editCoverPreview ? "Choose another image" : "Browse images"}
                </button>
              </div>
            )}

            {coverEditTarget.kind === "pdf" && (
              <input
                ref={editCoverImageInputRef}
                className="visually-hidden-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
                onChange={handleEditCoverImageChange}
              />
            )}
            <div className="modal-actions">
              <button className="cancel-button" type="button" onClick={closeCoverEditor}>Cancel</button>
              <button
                className="confirm-button"
                type="button"
                onClick={saveEditedCover}
                disabled={editCoverMode === "image" && !editCoverImage && !coverEditTarget.coverImage}
              >
                Save cover
              </button>
            </div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div
          className="modal-overlay rename-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) cancelNotebookRename();
          }}
        >
          <div
            className="create-modal rename-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-modal-title"
          >
            <div className="modal-heading">
              <div>
                <h2 id="rename-modal-title">
                  Rename {renameTarget.kind === "pdf" ? "book" : "notebook"}
                </h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={cancelNotebookRename}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <label className="field-label" htmlFor="rename-notebook-input">
              Name
            </label>
            <input
              id="rename-notebook-input"
              className="modal-input"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveNotebookRename();
                if (event.key === "Escape") cancelNotebookRename();
              }}
              autoFocus
              maxLength={120}
            />
            <div className="modal-actions">
              <button
                className="cancel-button"
                type="button"
                onClick={cancelNotebookRename}
              >
                Cancel
              </button>
              <button
                className="confirm-button"
                type="button"
                onClick={saveNotebookRename}
                disabled={!renameValue.trim()}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {notebookToDelete && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setNotebookToDelete(null);
            }
          }}
        >
          <div
            className="create-modal delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <div className="delete-modal-icon">
              <Trash2 size={25} />
            </div>

            <div className="delete-modal-content">
              <h2 id="delete-modal-title">Are you sure you want to delete?</h2>
              <p>
                <strong>{notebookToDelete.title}</strong> will be moved to the
                Trash. You can review it there later.
              </p>
            </div>

            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => setNotebookToDelete(null)}
              >
                Cancel
              </button>
              <button
                className="delete-confirm-button"
                onClick={confirmDeleteNotebook}
              >
                <Trash2 size={16} />
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}
      {exitConfirmation}
    </div>
  );
}

export default App;
