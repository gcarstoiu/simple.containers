<?PHP
/* simple.containers harness - run one of the plugin's PHP endpoints as the
 * server would: document root, CSRF already checked by Unraid's prepend. */
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['csrf_token'] ?? '') !== 'harness-csrf-token') { http_response_code(403); exit('csrf'); }
chdir($docroot);
$_SERVER['DOCUMENT_ROOT'] = $docroot;
require $file;
