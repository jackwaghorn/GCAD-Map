<?php
/**
 * Plugin Name: Night Mayor Globe
 * Description: Interactive 3D globe and directory of night mayor offices. Add it to a page with the shortcode [nm_globe].
 * Version:     1.0.0
 * Requires at least: 5.8
 */

if (!defined('ABSPATH')) {
    exit;
}

define('NM_GLOBE_DIR', plugin_dir_path(__FILE__) . 'build/');
define('NM_GLOBE_URL', plugin_dir_url(__FILE__) . 'build/');

function nm_globe_ver($file)
{
    $path = NM_GLOBE_DIR . $file;
    return file_exists($path) ? (string) filemtime($path) : '1';
}

add_action('wp_enqueue_scripts', function () {
    wp_register_style('nm-globe', NM_GLOBE_URL . 'nm-globe.css', [], nm_globe_ver('nm-globe.css'));
    wp_register_script('nm-globe', NM_GLOBE_URL . 'nm-globe.js', [], nm_globe_ver('nm-globe.js'), [
        'in_footer' => true,
        'strategy'  => 'defer',
    ]);

    $post = get_post();
    if (is_singular() && $post && has_shortcode($post->post_content, 'nm_globe')) {
        wp_enqueue_style('nm-globe');
    }
});

add_shortcode('nm_globe', function ($atts) {
    $atts = shortcode_atts(['src' => ''], $atts, 'nm_globe');
    $src  = $atts['src'] ?: NM_GLOBE_URL . 'offices.json?v=' . nm_globe_ver('offices.json');

    wp_enqueue_style('nm-globe');
    wp_enqueue_script('nm-globe');

    return '<div class="nm-globe-embed" data-nm-globe data-src="' . esc_url($src) . '"></div>';
});
