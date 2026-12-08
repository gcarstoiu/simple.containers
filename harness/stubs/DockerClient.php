<?PHP
/* simple.containers harness - stand-in for Unraid's DockerClient.php.
 *
 * Same globals and the same class and method names CreateDocker.php and the
 * docker Helpers.php call, answered from harness/fixtures instead of Docker.
 * Everything else the page uses is Unraid's real code (fetch-unraid.sh).
 */
require_once "$docroot/webGui/include/Wrappers.php";
require_once "$docroot/plugins/dynamix.docker.manager/include/Helpers.php";
if (!function_exists('_')) require_once "$docroot/webGui/include/Translations.php";

$scFixtures = getenv('HARNESS_FIXTURES') ?: '/app/harness/fixtures';
$scState    = getenv('HARNESS_STATE') ?: '/app/harness/state';

$dockerManPaths = [
  'autostart-file' => "$scState/unraid-autostart",
  'update-status'  => "$scState/unraid-update-status.json",
  'template-repos' => "$scState/template-repos",
  'templates-user' => "$scState/templates-user",
  'templates-usb'  => "$scState/templates-usb",
  'images'         => "$scState/images",
  'user-prefs'     => "$scState/userprefs.cfg",
  'plugin'         => "$docroot/plugins/dynamix.docker.manager",
  'images-ram'     => "$docroot/state/plugins/dynamix.docker.manager/images",
  'webui-info'     => "$docroot/state/plugins/dynamix.docker.manager/docker.json",
];

$driver = DockerUtil::driver();

$defaults  = (array)@parse_ini_file("$docroot/plugins/dynamix.docker.manager/default.cfg");
$dockercfg = array_replace($defaults, [
  'DOCKER_AUTHORING_MODE'  => getenv('HARNESS_AUTHORING') === 'yes' ? 'yes' : 'no',
  'DOCKER_APP_CONFIG_PATH' => '',
  'DOCKER_APP_UNRAID_PATH' => '',
]);

function sc_fixture($name) {
  global $scFixtures;
  return json_decode(file_get_contents("$scFixtures/$name.json"), true);
}

class DockerTemplates {
  public function getTemplates($type) {
    global $dockerManPaths;
    $dir = $type == 'user' ? $dockerManPaths['templates-user'] : $dockerManPaths['templates-usb'];
    $out = [];
    foreach (glob("$dir/*.xml") ?: [] as $path) $out[] = ['name' => basename($path, '.xml'), 'path' => $path];
    return $out;
  }
  public function getUserTemplatePath($name) {
    global $dockerManPaths;
    return $dockerManPaths['templates-user']."/my-$name.xml";
  }
  public function getIcon($repository, $name) { return ''; }
  public function getAllInfo() { return []; }
}

class DockerUpdate {}

class DockerClient {
  public function getDockerContainers() { return sc_fixture('containers'); }
  public function doesContainerExist($name) {
    foreach ($this->getDockerContainers() as $ct) if ($ct['Name'] == $name) return true;
    return false;
  }
  public function doesImageExist($image) { return true; }
  public function getContainerDetails($name) { return []; }
}

class DockerUtil {
  public static function driver() {
    return ['bridge' => 'bridge', 'host' => 'host', 'none' => 'null', 'br0' => 'macvlan', 'br0.10' => 'macvlan', 'proxynet' => 'bridge'];
  }
  public static function custom() { return ['br0', 'br0.10', 'proxynet']; }
  public static function network($custom) {
    $subnets = ['br0' => '10.0.0.0/24', 'br0.10' => '10.0.10.0/24', 'proxynet' => '172.18.0.0/16'];
    $list = ['bridge' => '', 'host' => '', 'none' => ''];
    foreach ($custom as $net) $list[$net] = $subnets[$net] ?? '';
    return $list;
  }
  public static function cpus() {
    $n = (int)(getenv('HARNESS_CORES') ?: 8);
    $out = [];
    for ($c = 0; $c < $n; $c++) $out[] = $c.','.($c + $n);
    return $out;
  }
  public static function host() { return '10.0.0.10'; }
  public static function myIP($name, $version = 4) {
    foreach (sc_fixture('containers') as $ct) if ($ct['Name'] == $name) return $ct['IP'] ?? '';
    return '';
  }
  public static function docker($cmd, $a = false) { return $a ? [] : ''; }
  public static function ensureImageTag($image): string { return strpos($image, ':') ? $image : "$image:latest"; }
}
