package app.continuum.mobile

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight

/**
 * Android adaptation of the shared design-system token JSON files.
 * Keep semantic values aligned with the shared web CSS custom properties.
 */
internal object FlowColors {
  val midnight = Color(0xFF111B2E)
  val blue = Color(0xFF4263EB)
  val blueHover = Color(0xFF3452D1)
  val teal = Color(0xFF27BDAE)
  val lightCanvas = Color(0xFFF8FAFC)
  val lightSurface = Color(0xFFFFFFFF)
  val lightSurfaceSoft = Color(0xFFEAF0F7)
  val lightText = Color(0xFF182235)
  val lightTextSecondary = Color(0xFF46546A)
  val lightMuted = Color(0xFF718096)
  val lightBorder = Color(0xFFE2E8F0)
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


internal object FlowTypography {
  val family: FontFamily = FontFamily(Font(R.font.inter_variable, FontWeight.Normal))
  val displaySize = 34.sp
  val displayLineHeight = 40.sp
  val pageTitleSize = 28.sp
  val pageTitleLineHeight = 34.sp
  val sectionSize = 21.sp
  val sectionLineHeight = 27.sp
  val cardTitleSize = 17.sp
  val bodySize = 16.sp
  val bodyLineHeight = 24.sp
  val supportingSize = 14.sp
  val supportingLineHeight = 21.sp
  val labelSize = 12.sp
}
