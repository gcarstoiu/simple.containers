<?PHP
/* simple.containers harness - router for PHP's built-in server.
 *
 *   /Docker/UpdateContainer?xmlTemplate=edit:<path>   Unraid's page, as on a server
 *   /Docker/AddContainer[?xmlTemplate=...]            the same, adding
 *   /                                                 a list of the pages above
 *   /_reset                                           fresh templates and no last apply
 *   /_last                                            what the last Apply posted and saved (JSON)
 *   /webGui/..., /plugins/...                         Unraid's files for the chosen tag, then the plugin's
 */
$tag     = getenv('UNRAID_TAG') ?: '7.3.2';
$app     = getenv('HARNESS_APP') ?: '/app';
$docroot = "$app/harness/.unraid/$tag/emhttp";
$plugin  = "$app/src/usr/local/emhttp/plugins/simple.containers";
$state   = getenv('HARNESS_STATE') ?: "$app/harness/state";
$uri     = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

function sc_reset_state() {
  global $app, $state;
  @mkdir("$state/templates-user", 0777, true);
  foreach (glob("$state/templates-user/*.xml") ?: [] as $f) unlink($f);
  foreach (glob("$app/harness/fixtures/templates-user/*.xml") as $f) copy($f, "$state/templates-user/".basename($f));
  @unlink("$state/last-apply.json");
}

function sc_static($file) {
  $types = ['css' => 'text/css', 'js' => 'text/javascript', 'png' => 'image/png', 'svg' => 'image/svg+xml',
            'gif' => 'image/gif', 'woff' => 'font/woff', 'woff2' => 'font/woff2', 'htm' => 'text/html', 'json' => 'application/json'];
  $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
  header('Content-Type: '.($types[$ext] ?? 'application/octet-stream'));
  readfile($file);
}

if (!is_dir("$state/templates-user")) sc_reset_state();

if ($uri === '/_reset') { sc_reset_state(); header('Content-Type: text/plain'); echo "ok\n"; return true; }
if ($uri === '/_last') {
  header('Content-Type: application/json');
  echo is_file("$state/last-apply.json") ? file_get_contents("$state/last-apply.json") : 'null';
  return true;
}

// The plugin's own files, then its PHP endpoints.
if (preg_match('#^/plugins/simple\.containers/(.+)$#', $uri, $m)) {
  $file = realpath("$plugin/$m[1]");
  if (!$file || strpos($file, $plugin) !== 0 || !is_file($file)) { http_response_code(404); return true; }
  if (substr($file, -4) === '.php') { require __DIR__.'/endpoint.php'; return true; }
  sc_static($file);
  return true;
}

// Unraid's folder browser, answered from the fixture tree.
if ($uri === '/webGui/include/FileTree.php') { require __DIR__.'/filetree.php'; return true; }

if (preg_match('#^/(webGui|plugins|languages)/#', $uri)) {
  $file = realpath($docroot.$uri);
  if (!$file || !is_file($file) || substr($file, -4) === '.php') { http_response_code(404); return true; }
  sc_static($file);
  return true;
}

if (preg_match('#^/[A-Za-z]+/(AddContainer|UpdateContainer)$#', $uri, $m)) {
  $scPageName = $m[1];
  require __DIR__.'/render.php';
  return true;
}

if ($uri === '/') {
  $t = "$state/templates-user";
  header('Content-Type: text/html');
  echo "<!doctype html><title>simple.containers harness</title><h1>Unraid $tag</h1><ul>";
  foreach (glob("$t/*.xml") as $f) echo "<li><a href='/Docker/UpdateContainer?xmlTemplate=edit:".urlencode($f)."'>Update ".htmlspecialchars(basename($f))."</a></li>";
  echo "<li><a href='/Docker/AddContainer'>Add container (no template)</a></li>";
  foreach (glob("$app/harness/fixtures/templates/*.xml") as $f) echo "<li><a href='/Docker/AddContainer?xmlTemplate=default:".urlencode($f)."'>Add from ".htmlspecialchars(basename($f))."</a></li>";
  echo "</ul>";
  return true;
}

http_response_code(404);
return true;
