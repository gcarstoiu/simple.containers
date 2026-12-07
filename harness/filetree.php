<?PHP
/* simple.containers harness - Unraid's FileTree.php, answered from fixtures/fs.
 *
 * Same request (dir, root, filter, show_parent) and the same markup as
 * webGui/include/FileTree.php, so the plugin's folder and device browsers
 * read it exactly as they read the real one.
 */
$fs   = "$app/harness/fixtures/fs";
$path = function ($d) { return substr($d, -1) == '/' ? $d : "$d/"; };
$root = $path($_POST['root'] ?? '/mnt/');
$dir  = $path($_POST['dir'] ?? $root);
if (($_POST['csrf_token'] ?? '') !== 'harness-csrf-token') { http_response_code(403); exit('csrf'); }
if (strpos($dir, $root) !== 0 || strpos($dir, '..') !== false || !is_dir($fs.$dir)) exit("ERROR: Filesystem directory not set in jqueryFileTree.php");
$filters = (array)($_POST['filter'] ?? '');
echo "<ul class='jqueryFileTree'>";
if (($_POST['show_parent'] ?? '') == 'true' && strlen($dir) > strlen($root)) {
  echo "<li class='directory collapsed'><a href='#' rel=\"".htmlspecialchars(dirname($dir), ENT_QUOTES)."\">..</a></li>";
}
$names = array_filter(scandir($fs.$dir), function ($n) { return $n[0] !== '.'; });
natcasesort($names);
foreach ($names as $n) if (is_dir("$fs$dir$n")) echo "<li class='directory collapsed'><a href='#' rel=\"".htmlspecialchars("$dir$n", ENT_QUOTES)."/\">".htmlspecialchars($n, ENT_QUOTES)."</a></li>";
foreach ($names as $n) if (!is_dir("$fs$dir$n")) {
  $ext = strtolower(pathinfo($n, PATHINFO_EXTENSION));
  foreach ($filters as $f) if (empty($f) || $ext === $f) { echo "<li class='file ext_$ext'><a href='#' rel=\"".htmlspecialchars("$dir$n", ENT_QUOTES)."\">".htmlspecialchars($n, ENT_QUOTES)."</a></li>"; break; }
}
echo "</ul>";
