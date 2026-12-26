package app.continuum.mobile

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Android adaptation of /design-system/tokens/*.json.
 * Keep semantic values aligned with the shared web CSS custom properties.
 */
internal object FlowColors {
  val midnight = Color(0xFF111B2E)
  val blue = Color(0xFF4263EB)
  val blueHover = Color(0xFF3452D1)
  val teal = Color(0xFF27BDAE)
  val lightCanvas = Color(0xFFF4F7FB)
  val lightSurface = Color(0xFFFFFFFF)
  val lightSurfaceSoft = Color(0xFFEAF0F7)
  val lightText = Color(0xFF182235)
  val lightTextSecondary = Color(0xFF46546A)
  val lightMuted = Color(0xFF718096)
  val lightBorder = Color(0xFFE1E8F0)
  val lightBorderStrong = Color(0xFFC9D4E2)
  val darkCanvas = Color(0xFF111B2E)
  val darkSurface = Color(0xFF182235)
  val darkSurfaceRaised = Color(0xFF202D43)
  val darkSurfaceSoft = Color(0xFF26354C)
  val darkText = Color(0xFFF2F6FC)
  val darkTextSecondary = Color(0xFFCBD5E3)
  val darkMuted = Color(0xFF9AAAC0)
  val darkBorder = Color(0xFF33445D)
  val darkBorderStrong = Color(0xFF465A75)
  val success = Color(0xFF16865A)
  val warning = Color(0xFFA66B12)
  val warningContainer = Color(0xFFFFF2D8)
  val error = Color(0xFFC34242)
  val errorDark = Color(0xFFFF8585)
}

internal object FlowDimensions {
  val radiusSmall: Dp = 10.dp
  val radiusMedium: Dp = 13.dp
  val radiusLarge: Dp = 18.dp
  val radiusExtraLarge: Dp = 24.dp
  val pageGutter: Dp = 20.dp
  val cardPadding: Dp = 16.dp
  val cardGap: Dp = 12.dp
}

