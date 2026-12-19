export interface AndroidFileEntry {
  path: string;
  language: string;
  description: string;
  code: string;
}

export const ANDROID_PROJECT_FILES: AndroidFileEntry[] = [
  {
    path: 'app/build.gradle.kts',
    language: 'kotlin',
    description: 'Native Android Gradle configuration (Compose, Material 3, Coil, Firebase BoM).',
    code: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

android {
    namespace = "app.pixora.android"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.pixora.android"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildFeatures {
        compose = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.15"
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.navigation:navigation-compose:2.8.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")

    // Coil image loading & disk caching
    implementation("io.coil-kt:coil-compose:2.7.0")

    // Shared Firebase backend (same project as Web)
    implementation(platform("com.google.firebase:firebase-bom:33.6.0"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")
    implementation("com.google.firebase:firebase-storage-ktx")
    implementation("com.google.android.gms:play-services-auth:21.2.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
}`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    description: 'Permissions for internet access, setting native wallpapers, and managing downloads.',
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.SET_WALLPAPER" />
    <uses-permission android:name="android.permission.SET_WALLPAPER_HINTS" />

    <application
        android:name=".PixoraApp"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="PIXORA"
        android:supportsRtl="true"
        android:theme="@style/Theme.Pixora">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/ui/theme/Theme.kt',
    language: 'kotlin',
    description: 'Shared PIXORA Material 3 dark and light design system tokens matching Web.',
    code: `package app.pixora.android.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val ObsidianBg = Color(0xFF0A0A0F)
val ObsidianSurface = Color(0xFF14141D)
val PixoraViolet = Color(0xFF7C5CFF)
val PixoraBlue = Color(0xFF3B82F6)
val LightBg = Color(0xFFF8F9FC)
val LightSurface = Color(0xFFFFFFFF)

private val DarkColors = darkColorScheme(
    primary = PixoraViolet,
    secondary = PixoraBlue,
    background = ObsidianBg,
    surface = ObsidianSurface,
    onBackground = Color(0xFFF4F5F8),
    onSurface = Color(0xFFF4F5F8)
)

private val LightColors = lightColorScheme(
    primary = PixoraViolet,
    secondary = PixoraBlue,
    background = LightBg,
    surface = LightSurface,
    onBackground = Color(0xFF111318),
    onSurface = Color(0xFF111318)
)

@Composable
fun PixoraTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/data/WallpaperModels.kt',
    language: 'kotlin',
    description: 'Shared Firestore document models matching Web firebase-blueprint.json.',
    code: `package app.pixora.android.data

data class Wallpaper(
    val id: String = "",
    val title: String = "",
    val description: String = "",
    val category: String = "",
    val tags: List<String> = emptyList(),
    val creatorId: String = "",
    val creatorName: String = "",
    val creatorHandle: String = "",
    val thumbnailUrl: String = "",
    val originalUrl: String = "",
    val width: Int = 1440,
    val height: Int = 2560,
    val resolutionLabel: String = "QHD+",
    val status: String = "approved",
    val likesCount: Long = 0,
    val savesCount: Long = 0,
    val downloadsCount: Long = 0
)`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/data/PixoraRepository.kt',
    language: 'kotlin',
    description: 'Paginated Firestore repository targeting the shared PIXORA database ID.',
    code: `package app.pixora.android.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.tasks.await

class PixoraRepository {
    // Explicit named database ID matching Web firebase-applet-config.json
    private val db = Firebase.firestore("ai-studio-f63b2e28-18f9-4dfa-9f4c-a72880d31fed")

    suspend fun fetchApprovedWallpapers(
        category: String? = null,
        pageSize: Long = 20,
        lastDoc: DocumentSnapshot? = null
    ): Pair<List<Wallpaper>, DocumentSnapshot?> {
        var query: Query = db.collection("wallpapers")
            .whereEqualTo("status", "approved")
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .limit(pageSize)

        if (!category.isNullOrBlank() && category != "All") {
            query = query.whereEqualTo("category", category)
        }
        if (lastDoc != null) {
            query = query.startAfter(lastDoc)
        }

        val snap = query.get().await()
        val items = snap.documents.mapNotNull { it.toObject(Wallpaper::class.java) }
        return items to snap.documents.lastOrNull()
    }
}`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/platform/WallpaperSetter.kt',
    language: 'kotlin',
    description: 'Native Android WallpaperManager helper for Home Screen, Lock Screen, or Both.',
    code: `package app.pixora.android.platform

import android.app.WallpaperManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.BitmapDrawable
import coil.ImageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

enum class WallpaperTarget { HOME, LOCK, BOTH }

object WallpaperSetter {
    suspend fun applyFromUrl(
        context: Context,
        imageUrl: String,
        target: WallpaperTarget
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val loader = ImageLoader(context)
            val request = ImageRequest.Builder(context)
                .data(imageUrl)
                .allowHardware(false)
                .build()
            val result = loader.execute(request) as? SuccessResult
                ?: error("Failed to download wallpaper bitmap")
            val bitmap: Bitmap = (result.drawable as BitmapDrawable).bitmap

            val manager = WallpaperManager.getInstance(context)
            val flag = when (target) {
                WallpaperTarget.HOME -> WallpaperManager.FLAG_SYSTEM
                WallpaperTarget.LOCK -> WallpaperManager.FLAG_LOCK
                WallpaperTarget.BOTH -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
            }
            manager.setBitmap(bitmap, null, true, flag)
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/platform/DownloadHelper.kt',
    language: 'kotlin',
    description: 'Native DownloadManager helper storing original quality images in Pictures/PIXORA.',
    code: `package app.pixora.android.platform

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment

object DownloadHelper {
    fun enqueueWallpaperDownload(context: Context, title: String, originalUrl: String): Long {
        val safeName = title.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')
        val request = DownloadManager.Request(Uri.parse(originalUrl))
            .setTitle(title)
            .setDescription("Downloading original wallpaper from PIXORA")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationInExternalPublicDir(
                Environment.DIRECTORY_PICTURES,
                "PIXORA/\${safeName.ifBlank { "wallpaper" }}.jpg"
            )
            .setAllowedOverMetered(true)
            .setAllowedOverRoaming(false)

        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        return dm.enqueue(request)
    }
}`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/ui/DiscoverScreen.kt',
    language: 'kotlin',
    description: 'Jetpack Compose staggered masonry feed with Coil lazy loading and pull-to-refresh.',
    code: `package app.pixora.android.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.staggeredgrid.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import app.pixora.android.data.Wallpaper

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscoverScreen(
    wallpapers: List<Wallpaper>,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    onSelectWallpaper: (Wallpaper) -> Unit
) {
    PullToRefreshBox(isRefreshing = isRefreshing, onRefresh = onRefresh) {
        LazyVerticalStaggeredGrid(
            columns = StaggeredGridCells.Adaptive(minSize = 164.dp),
            contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalItemSpacing = 10.dp,
            modifier = Modifier.fillMaxSize()
        ) {
            items(wallpapers, key = { it.id }) { item ->
                val aspect = (item.width.toFloat() / item.height.toFloat()).coerceIn(0.55f, 1.8f)
                Card(
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onSelectWallpaper(item) }
                ) {
                    AsyncImage(
                        model = item.thumbnailUrl,
                        contentDescription = item.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(aspect)
                            .clip(RoundedCornerShape(16.dp))
                    )
                }
            }
        }
    }
}`,
  },
  {
    path: 'app/src/main/java/app/pixora/android/data/GlobalDiscoveryRepository.kt',
    language: 'kotlin',
    description: 'Reads legally verified external wallpaper metadata from the shared Firestore /discovered_images collection.',
    code: `package app.pixora.android.data

import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.tasks.await

data class DiscoveredImage(
    val id: String = "",
    val title: String = "",
    val creator: String = "",
    val sourceProvider: String = "",
    val sourceUrl: String = "",
    val previewUrl: String = "",
    val downloadUrl: String? = null,
    val licenseName: String = "",
    val licenseUrl: String = "",
    val attributionText: String = "",
    val allowsRedistribution: Boolean = false,
    val width: Int = 1080,
    val height: Int = 1920,
    val category: String = "Nature",
    val verificationStatus: String = "approved"
)

class GlobalDiscoveryRepository(
    private val db: FirebaseFirestore = FirebaseFirestore.getInstance()
) {
    suspend fun fetchApproved(category: String? = null, limitCount: Long = 40): List<DiscoveredImage> {
        var q: Query = db.collection("discovered_images")
            .whereEqualTo("verificationStatus", "approved")
        if (!category.isNullOrBlank() && category != "All") {
            q = q.whereEqualTo("category", category)
        }
        return q.limit(limitCount).get().await().toObjects(DiscoveredImage::class.java)
    }
}`,
  },
];

export const DEPLOYMENT_DOCS = {
  envVars: [
    {name: 'GEMINI_API_KEY', scope: 'Server only', desc: 'Optional server-side API key used exclusively by /api/studio/generate when Pixora Studio AI generation is activated.'},
    {name: 'UNSPLASH_ACCESS_KEY', scope: 'Server only', desc: 'Optional official Unsplash API access key enabling live Unsplash search (remote CDN links only, never bulk re-hosted).'},
    {name: 'PEXELS_API_KEY', scope: 'Server only', desc: 'Optional official Pexels API key enabling live Pexels photography search (remote CDN links only).'},
    {name: 'OPENVERSE_CLIENT_ID / OPENVERSE_CLIENT_SECRET', scope: 'Server only', desc: 'Optional Openverse OAuth credentials for higher API rate limits.'},
    {name: 'NASA_API_KEY', scope: 'Server only', desc: 'Optional NASA API key (NASA Image & Video Library works without a key by default).'},
    {name: 'APP_URL', scope: 'Server / Runtime', desc: 'Public base URL injected by the hosting environment for links and endpoints.'},
    {name: 'PORT', scope: 'Server only', desc: 'HTTP server port (defaults to 3000).'},
  ],
  testingChecklist: [
    'Verify Pinterest-style masonry feed preserves natural image aspect ratios across mobile (390px), tablet, and desktop (1440px).',
    'Toggle Dark and Light themes and verify WCAG contrast across navigation, cards, modals, and forms.',
    'Filter across all 17 categories (including Fantasy) and switch between All, Curated, and Global feeds.',
    'Search Global Live Sources across Wikimedia Commons, Openverse, NASA, and Internet Archive; confirm Unsplash/Pexels honestly report Key required when unset.',
    'Open a discovered Wallpaper Detail modal: verify License & Provenance panel, attribution copy button, Original source & License terms links, and license-aware download routing.',
    'Create, rename, delete, and toggle Public/Private visibility on user collections.',
    'Test Upload validation: confirm invalid MIME types, oversized files, missing title/category, or unchecked ownership block submission.',
    'Sign in via Google Sign-In popup and confirm profile sync and pending upload visibility.',
    'Review Admin Dashboard Global Discovery tab KPIs, provider limits table, manual import runner, schedule controls, and license review queue.',
    'Confirm PWA manifest, icons, service worker registration, and in-app install button behavior.',
    'Confirm Pixora Studio reports honest server configuration status without faking AI image outputs.',
  ],
};
