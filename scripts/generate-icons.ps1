# Génère les icônes Noctua IE haute visibilité (logo chouette agrandi + nom NOCTUA IE)
# Sorties : public/icons/icon-512.png, icon-maskable-512.png, icon-192.png, noctua-ie.ico (multi-tailles 256/128/64/48/32/16)

Add-Type -AssemblyName System.Drawing

function New-RoundedRectPath {
  param([float]$x, [float]$y, [float]$w, [float]$h, [float]$r)
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Draw-NoctuaMasterBitmap {
  param([int]$size = 1024, [bool]$maskable = $false)

  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::Transparent)

  $s = [float]$size / 1024.0

  # 1. Fond plein cadre (marge minimale pour maximiser la taille sur le Bureau Windows)
  $pad = if ($maskable) { 0.0 } else { 10.0 * $s }
  $radius = if ($maskable) { 0.0 } else { 168.0 * $s }
  $rectW = $size - 2 * $pad
  $rectH = $size - 2 * $pad

  $tilePath = if ($maskable) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath
    $p.AddRectangle((New-Object System.Drawing.RectangleF(0, 0, $size, $size)))
    $p
  } else {
    New-RoundedRectPath -x $pad -y $pad -w $rectW -h $rectH -r $radius
  }

  # Fond de base Obsidian plein sur toute la tuile (évite tout coin hors-ellipse)
  $baseFillBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 4, 9, 20))
  $g.FillPath($baseFillBrush, $tilePath)
  $baseFillBrush.Dispose()

  # Dégradé radial sombre Obsidian / Deep Navy avec halo bleu électrique au centre
  $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $bgPath.AddEllipse(-220 * $s, -220 * $s, 1464 * $s, 1464 * $s)
  $bgBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($bgPath)
  $bgBrush.CenterPoint = New-Object System.Drawing.PointF((512.0 * $s), (390.0 * $s))
  $bgBrush.CenterColor = [System.Drawing.Color]::FromArgb(255, 19, 49, 96)
  $bgBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(255, 4, 9, 20))
  $g.FillPath($bgBrush, $tilePath)

  # Clip interne sur la tuile arrondie pour des coins 100% parfaits sans aucun débordement
  $g.SetClip($tilePath)

  # Halo cyan diffus derrière la chouette
  $owlHaloPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $owlHaloPath.AddEllipse(100 * $s, 40 * $s, 824 * $s, 720 * $s)
  $owlHaloBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($owlHaloPath)
  $owlHaloBrush.CenterPoint = New-Object System.Drawing.PointF((512.0 * $s), (360.0 * $s))
  $owlHaloBrush.CenterColor = [System.Drawing.Color]::FromArgb(85, 0, 229, 255)
  $owlHaloBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 0, 229, 255))
  $g.FillEllipse($owlHaloBrush, 100 * $s, 40 * $s, 824 * $s, 720 * $s)
  $owlHaloBrush.Dispose()
  $owlHaloPath.Dispose()

  # Helper pour convertir les coordonnées de la chouette (très grande : remplit 78% de la largeur et 68% de la hauteur)
  $scaleFactor = if ($maskable) { 0.84 } else { 1.0 }
  $ox = 512.0 * $s
  $oy = if ($maskable) { 410.0 * $s } else { 366.0 * $s }

  function Pt([float]$ux, [float]$uy) {
    # Coordonnées normalisées autour de (0,0) dans [-400..400] x [-300..300]
    return New-Object System.Drawing.PointF(($ox + $ux * $s * $scaleFactor), ($oy + $uy * $s * $scaleFactor))
  }

  # Géométrie de la chouette électrique (grand format, traits épais ultra-lisibles)
  $outerPts = @(
    (Pt -315 -285), # Pointe oreille gauche
    (Pt -135 -180), # Sommet gauche
    (Pt    0 -225), # Sommet centre
    (Pt  135 -180), # Sommet droit
    (Pt  315 -285), # Pointe oreille droite
    (Pt  272  -45), # Tempe droite
    (Pt  335   88), # Joue droite externe
    (Pt  195  265), # Bas droite
    (Pt    0  350), # Menton pointe
    (Pt -195  265), # Bas gauche
    (Pt -335   88), # Joue gauche externe
    (Pt -272  -45)  # Tempe gauche
  )

  $browPts = @(
    (Pt -275 -225),
    (Pt  -72  -72),
    (Pt    0   12),
    (Pt   72  -72),
    (Pt  275 -225)
  )

  $cheekPts = @(
    (Pt -272  -45),
    (Pt -200  115),
    (Pt    0  255),
    (Pt  200  115),
    (Pt  272  -45)
  )

  $innerV = @(
    (Pt -155  170),
    (Pt    0  295),
    (Pt  155  170)
  )

  $beakPts = @(
    (Pt    0   18),
    (Pt  -46  115),
    (Pt    0  178),
    (Pt   46  115)
  )

  $sw = $s * $scaleFactor

  # Fonction de tracé néon (halo + coeur vif)
  function Draw-GlowPolygon($pts, [System.Drawing.Color]$coreColor, [float]$coreWidth, [bool]$closed) {
    foreach ($layer in @(
      @{ alpha = 45; mult = 3.2 },
      @{ alpha = 105; mult = 1.9 },
      @{ alpha = 255; mult = 1.0 }
    )) {
      $c = [System.Drawing.Color]::FromArgb($layer.alpha, $coreColor.R, $coreColor.G, $coreColor.B)
      $pen = New-Object System.Drawing.Pen($c, ($coreWidth * $layer.mult * $sw))
      $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
      $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
      $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
      if ($closed) {
        $g.DrawPolygon($pen, $pts)
      } else {
        $g.DrawLines($pen, $pts)
      }
      $pen.Dispose()
    }
  }

  # Remplissage subtil sombre interne de la chouette pour un fort contraste
  $owlFillBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(170, 5, 14, 32))
  $g.FillPolygon($owlFillBrush, $outerPts)
  $owlFillBrush.Dispose()

  # Facettes joues (bleu électrique profond)
  Draw-GlowPolygon $cheekPts ([System.Drawing.Color]::FromArgb(255, 37, 130, 255)) 18 $false
  Draw-GlowPolygon $innerV ([System.Drawing.Color]::FromArgb(255, 0, 215, 255)) 14 $false

  # Silhouette externe + oreilles (cyan vif)
  Draw-GlowPolygon $outerPts ([System.Drawing.Color]::FromArgb(255, 0, 229, 255)) 26 $true

  # Sourcil V lumineux
  Draw-GlowPolygon $browPts ([System.Drawing.Color]::FromArgb(255, 110, 244, 255)) 22 $false

  # Bec losange
  $beakBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(120, 0, 229, 255))
  $g.FillPolygon($beakBrush, $beakPts)
  $beakBrush.Dispose()
  Draw-GlowPolygon $beakPts ([System.Drawing.Color]::FromArgb(255, 0, 229, 255)) 18 $true

  # Yeux circulaires brillants (grands et très expressifs même en 48x48)
  foreach ($eyeSign in @(-1, 1)) {
    $ec = Pt ($eyeSign * 140) 8
    $rOuter = 82 * $sw
    $rPupil = 34 * $sw

    # Halo œil
    $eyeGlowPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(80, 0, 229, 255), 34 * $sw)
    $g.DrawEllipse($eyeGlowPen, $ec.X - $rOuter, $ec.Y - $rOuter, $rOuter * 2, $rOuter * 2)
    $eyeGlowPen.Dispose()

    # Anneau externe lumineux blanc-cyan
    $eyeRingPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 190, 248, 255), 22 * $sw)
    $g.DrawEllipse($eyeRingPen, $ec.X - $rOuter, $ec.Y - $rOuter, $rOuter * 2, $rOuter * 2)
    $eyeRingPen.Dispose()

    # Halo pupille
    $pHaloBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(120, 0, 229, 255))
    $g.FillEllipse($pHaloBrush, $ec.X - ($rPupil * 1.5), $ec.Y - ($rPupil * 1.5), $rPupil * 3.0, $rPupil * 3.0)
    $pHaloBrush.Dispose()

    # Pupille blanche/cyan ultra-vive
    $pBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 240, 253, 255))
    $g.FillEllipse($pBrush, $ec.X - $rPupil, $ec.Y - $rPupil, $rPupil * 2, $rPupil * 2)
    $pBrush.Dispose()
  }

  # Petits nœuds de circuit latéraux
  $nodePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 0, 229, 255), 16 * $sw)
  $nodePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $nodePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $nodeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 0, 229, 255))
  foreach ($side in @(-1, 1)) {
    $p1 = Pt ($side * 335) 18
    $p2 = Pt ($side * 405) 18
    $g.DrawLine($nodePen, $p1, $p2)
    $nr = 18 * $sw
    $g.FillEllipse($nodeBrush, $p2.X - $nr, $p2.Y - $nr, $nr * 2, $nr * 2)
  }
  $nodePen.Dispose()
  $nodeBrush.Dispose()

  # 2. Nom "NOCTUA IE" en très grand, gras, ultra-lisible dans le bas de l'icône
  $fontFamily = "Segoe UI"
  $fontSize = if ($maskable) { 122 * $s } else { 142 * $s }
  $font = New-Object System.Drawing.Font($fontFamily, $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

  $sf = New-Object System.Drawing.StringFormat([System.Drawing.StringFormat]::GenericTypographic)
  $sf.FormatFlags = $sf.FormatFlags -bor [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces

  $txt1 = "NOCTUA "
  $txt2 = "IE"
  $m1 = $g.MeasureString($txt1, $font, 2000, $sf)
  $m2 = $g.MeasureString($txt2, $font, 2000, $sf)
  $totalW = $m1.Width + $m2.Width
  $startX = ($size - $totalW) / 2.0
  $textY = if ($maskable) { 746.0 * $s } else { 774.0 * $s }

  # Bandeau sombre subtil pleine largeur derrière le texte (clipté proprement aux coins arrondis)
  $bandRect = New-Object System.Drawing.RectangleF(0, ($textY - 14 * $s), $size, ($size - ($textY - 14 * $s)))
  $bandBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(175, 3, 8, 18))
  $g.FillRectangle($bandBrush, $bandRect)
  $bandBrush.Dispose()

  # Fin filet séparateur cyan lumineux au-dessus du nom
  $sepPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(110, 0, 229, 255), 4 * $s)
  $g.DrawLine($sepPen, (110 * $s), ($textY - 14 * $s), ($size - 110 * $s), ($textY - 14 * $s))
  $sepPen.Dispose()

  # Ombre portée nette sous le texte
  $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(220, 0, 0, 0))
  $g.DrawString($txt1, $font, $shadowBrush, ($startX + 4 * $s), ($textY + 5 * $s), $sf)
  $g.DrawString($txt2, $font, $shadowBrush, ($startX + $m1.Width + 4 * $s), ($textY + 5 * $s), $sf)
  $shadowBrush.Dispose()

  # Halo cyan sur "IE"
  $ieGlowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(95, 0, 229, 255))
  foreach ($dx in @(-3, 0, 3)) {
    foreach ($dy in @(-3, 0, 3)) {
      $g.DrawString($txt2, $font, $ieGlowBrush, ($startX + $m1.Width + $dx * $s), ($textY + $dy * $s), $sf)
    }
  }
  $ieGlowBrush.Dispose()

  # Texte final : NOCTUA en blanc pur, IE en cyan électrique
  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 255, 255))
  $cyanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 0, 229, 255))
  $g.DrawString($txt1, $font, $whiteBrush, $startX, $textY, $sf)
  $g.DrawString($txt2, $font, $cyanBrush, ($startX + $m1.Width), $textY, $sf)

  # Fin du clip interne + bordure lumineuse bleu cyan électrique parfaitement nette par-dessus
  $g.ResetClip()
  if (-not $maskable) {
    $glowBorderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(85, 0, 229, 255), 26 * $s)
    $g.DrawPath($glowBorderPen, $tilePath)
    $glowBorderPen.Dispose()

    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 0, 229, 255), 14 * $s)
    $g.DrawPath($borderPen, $tilePath)
    $borderPen.Dispose()
  }

  $whiteBrush.Dispose()
  $cyanBrush.Dispose()
  $font.Dispose()
  $sf.Dispose()
  $bgBrush.Dispose()
  $bgPath.Dispose()
  $tilePath.Dispose()
  $g.Dispose()

  return $bmp
}

function Resize-Bitmap {
  param([System.Drawing.Bitmap]$src, [int]$w, [int]$h)
  $dst = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.DrawImage($src, 0, 0, $w, $h)
  $g.Dispose()
  return $dst
}

function Write-MultiSizeIco {
  param([System.Drawing.Bitmap]$master, [string]$outPath, [int[]]$sizes)

  $pngBlobs = @()
  foreach ($sz in $sizes) {
    $resized = Resize-Bitmap -src $master -w $sz -h $sz
    $ms = New-Object System.IO.MemoryStream
    $resized.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $pngBlobs += ,@{ size = $sz; bytes = $ms.ToArray() }
    $ms.Dispose()
    $resized.Dispose()
  }

  $outStream = [System.IO.File]::Create($outPath)
  $bw = New-Object System.IO.BinaryWriter($outStream)

  # ICONDIR header (6 bytes)
  $bw.Write([UInt16]0)                   # Reserved
  $bw.Write([UInt16]1)                   # Type = 1 (ICO)
  $bw.Write([UInt16]$pngBlobs.Count)     # Image count

  # Offset de début des données PNG = 6 + 16 * N
  [UInt32]$offset = 6 + (16 * $pngBlobs.Count)

  foreach ($item in $pngBlobs) {
    $dimByte = if ($item.size -ge 256) { [byte]0 } else { [byte]$item.size }
    $bw.Write($dimByte)                   # Width (0 = 256)
    $bw.Write($dimByte)                   # Height (0 = 256)
    $bw.Write([byte]0)                    # ColorCount
    $bw.Write([byte]0)                    # Reserved
    $bw.Write([UInt16]1)                  # Planes
    $bw.Write([UInt16]32)                 # BitCount
    $bw.Write([UInt32]$item.bytes.Length) # BytesInRes
    $bw.Write($offset)                    # ImageOffset
    $offset += [UInt32]$item.bytes.Length
  }

  foreach ($item in $pngBlobs) {
    $bw.Write($item.bytes)
  }

  $bw.Flush()
  $bw.Dispose()
  $outStream.Dispose()
}

$outDir = Join-Path $PSScriptRoot "..\public\icons"
$master = Draw-NoctuaMasterBitmap -size 1024 -maskable $false
$masterMaskable = Draw-NoctuaMasterBitmap -size 1024 -maskable $true

$png512 = Resize-Bitmap -src $master -w 512 -h 512
$png512.Save((Join-Path $outDir "icon-512.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$png512.Dispose()

$pngMask512 = Resize-Bitmap -src $masterMaskable -w 512 -h 512
$pngMask512.Save((Join-Path $outDir "icon-maskable-512.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$pngMask512.Dispose()

$png192 = Resize-Bitmap -src $master -w 192 -h 192
$png192.Save((Join-Path $outDir "icon-192.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$png192.Dispose()

Write-MultiSizeIco -master $master -outPath (Join-Path $outDir "noctua-ie.ico") -sizes @(256, 128, 64, 48, 32, 16)

$master.Dispose()
$masterMaskable.Dispose()

Write-Host "Icones Noctua IE grand format + nom generees avec succes !"
