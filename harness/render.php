<?PHP
/* simple.containers harness - Unraid's Add/Update Container page.
 *
 * Builds what DefaultPageLayout.php builds around the page, as far as the
 * page needs it: the head with Unraid's stylesheets and dynamix.js, the
 * inline helpers (csrf_token, done(), the CSRF prefilter), every installed
 * Menu="Buttons" page evaluated in the head exactly as Unraid does it, then
 * the page's title bar and the real CreateDocker.php.
 *
 * An Apply (POST with contName) is not run against Docker: Unraid's own
 * postToXML() and xmlToCommand() turn the post into the template XML and the
 * docker command, both are saved, and /_last returns them to the tests.
 *
 * Globals set by router.php: $docroot, $plugin, $state, $scPageName.
 */
chdir($docroot);
$_SERVER['DOCUMENT_ROOT'] = $docroot;

$theme   = preg_replace('/[^a-z]/', '', $_GET['theme'] ?? getenv('HARNESS_THEME') ?: 'black');
$display = ['theme' => $theme, 'tabs' => 1, 'resize' => 0, 'locale' => ''];
$tabbed  = false;
$locale  = '';
$var     = parse_ini_file("$docroot/state/var.ini");

class ScHarnessThemeHelper {
  public function isLightTheme() { global $theme; return in_array($theme, ['white', 'azure']); }
}
$themeHelper = new ScHarnessThemeHelper();

require_once "$docroot/webGui/include/Helpers.php";
require_once "$docroot/webGui/include/Translations.php";

$myPage = [
  'name' => $scPageName, 'root' => 'plugins/dynamix.docker.manager',
  'Title' => $scPageName == 'AddContainer' ? 'Add Container' : 'Update Container',
  'file' => "$docroot/plugins/dynamix.docker.manager/$scPageName.page",
];

/* ---- Apply ---------------------------------------------------------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['contName'])) {
  require_once "$docroot/plugins/dynamix.docker.manager/include/DockerClient.php";
  // As CreateDocker.php sets them before it handles a post.
  $custom = DockerUtil::custom();
  $subnet = DockerUtil::network($custom);
  $cpus   = DockerUtil::cpus();
  $postXML = postToXML($_POST, false);
  [$cmd, $Name, $Repository] = xmlToCommand($postXML, false);
  if ($Name) file_put_contents($dockerManPaths['templates-user']."/my-$Name.xml", $postXML);
  file_put_contents("$state/last-apply.json", json_encode(['post' => $_POST, 'xml' => $postXML, 'cmd' => $cmd], JSON_PRETTY_PRINT));
  header('Content-Type: text/html');
  echo "<!doctype html><title>Applied</title><h1 id='applied'>Applied $Name</h1><pre id='xml'>".htmlspecialchars($postXML)."</pre><pre id='cmd'>".htmlspecialchars($cmd)."</pre>";
  return;
}

/* ---- Buttons pages, as DefaultPageLayout.php evaluates them ---------- */
function sc_harness_pages($root) {
  $pages = [];
  foreach (glob("$root/*/*.page") ?: [] as $file) {
    $raw = file_get_contents($file);
    [$head, $text] = array_pad(explode("\n---\n", $raw, 2), 2, '');
    $page = parse_ini_string($head) ?: [];
    $page['file'] = $file;
    $page['name'] = basename($file, '.page');
    $page['root'] = 'plugins/'.basename(dirname($file));
    $page['text'] = $text;
    $pages[] = $page;
  }
  return $pages;
}
$buttonPages = array_filter(sc_harness_pages(dirname($plugin)), function ($p) {
  return preg_match('/(^|\s)Buttons(:|\s|$)/', $p['Menu'] ?? '');
});

?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tower/<?=$scPageName?></title>
<link type="text/css" rel="stylesheet" href="/webGui/styles/jquery.ui.css">
<link type="text/css" rel="stylesheet" href="/webGui/styles/jquery.sweetalert.css">
<link type="text/css" rel="stylesheet" href="/webGui/styles/default-color-palette.css">
<link type="text/css" rel="stylesheet" href="/webGui/styles/default-base.css">
<link type="text/css" rel="stylesheet" href="/webGui/styles/default-dynamix.css">
<link type="text/css" rel="stylesheet" href="/webGui/styles/themes/<?=$theme?>.css">
<script src="/webGui/javascript/dynamix.js"></script>
<script src="/webGui/javascript/translate.en_US.js"></script>
<script>
var csrf_token = "<?=$var['csrf_token']?>";
var formHasUnsavedChanges = false;
function done(key) { location.replace('/Docker'); }
function openTerminal() {}
$.ajaxPrefilter(function (s) {
  if (s.type.toLowerCase() == 'post' && !s.crossDomain) {
    s.data = s.data || '';
    s.data += s.data ? '&' : '';
    s.data += 'csrf_token=' + csrf_token;
  }
});
</script>
<?php
foreach ($buttonPages as $button) {
  $evalContent = '?>'.parse_text($button['text']);
  $evalFile = $button['file'];
  include "$docroot/webGui/include/DefaultPageLayout/evalContent.php";
}
?>
</head>
<body>
<?php /* Unraid's menu bar (DefaultPageLayout/Navigation/Main.php) with the
 * classes its stylesheet styles: on wide screens it sticks to the top. */ ?>
<div id="menu"><div class="nav-tile"><?php foreach (['Main', 'Shares', 'Users', 'Settings', 'Plugins', 'Docker', 'VMs', 'Apps', 'Tools'] as $n): ?><div class="nav-item<?=$n == 'Docker' ? ' active' : ''?>"><a href="/<?=$n?>"><?=$n?></a></div><?php endforeach; ?></div><div class="nav-tile right"></div></div>
<div id="displaybox">
<div class="content">
<div class="title"><span class="left"><?=$myPage['Title']?></span><span class="right inline-flex flex-row items-center gap-1"></span></div>
<?php
if ($scPageName == 'AddContainer' && session_status() === PHP_SESSION_ACTIVE) session_write_close();
eval('?>'.parse_file("$docroot/plugins/dynamix.docker.manager/include/CreateDocker.php"));
?>
</div>
</div>
<script>
<?php
/* Unraid's own link handler from BodyInlineJS.php (the external-link warning),
 * cut out as it is, so links on the page meet the same rules as on a server. */
$bodyJS = @file_get_contents("$docroot/webGui/include/DefaultPageLayout/BodyInlineJS.php") ?: '';
if (preg_match("/function isValidURL\(url\).*?\n\\$\('body'\)\.on\('click','a,\.ca_href'.*?\n\}\);\n/s", $bodyJS, $m)) {
  $guiPages = array_map(function ($f) { return basename($f, '.page'); }, glob("$docroot/plugins/*/*.page") ?: []);
  echo 'var gui_pages_available = '.json_encode($guiPages).";\n";
  eval('?>'.$m[0]);
} else {
  echo "console.error('harness: Unraid\\'s link handler not found in BodyInlineJS.php');\n";
}
?>
</script>
</body>
</html>
