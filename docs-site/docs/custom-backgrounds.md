# Custom Backgrounds

Load custom background images during video calls from your own web server.

:::warning Future Changes
Microsoft Teams now supports custom backgrounds natively in the browser. This workaround may be **removed in future releases** to reduce application complexity. Consider using the native Teams custom background feature when possible.
:::

:::tip
See the [example README](https://github.com/IsmaelMartinez/teams-for-linux/tree/main/app/customBackground/example/README.md) for a complete implementation example.
:::

## Important Considerations

1. **Enabling the Feature:**  
   To activate custom backgrounds, launch the application with:  
   `--customBackground.enabled=true`

   For Apache2 users, you might need to add a configuration like the following
   in your `/etc/apache2/apache2.conf`:

   ```xml
   <Directory /var/www/>
     Header set Access-Control-Allow-Origin "*"
     Options Indexes FollowSymLinks
     AllowOverride None
     Require all granted
   </Directory>
   ```

2. **Static Image Management:**  
   The app does not currently support adding or removing custom images
   dynamically. You must host your images on a local or remote web server.

3. **Configuration Options:**  
   Custom backgrounds use one configuration option:

   - `customBackground.serviceBaseUrl`: The base URL of your web server providing custom
     background images.

   `customBackground.configFetchInterval` is still accepted so existing
   configuration files keep working, but it has no effect.

4. **URL Structure for Images:**  
   Custom images are always loaded using the pattern:  
   `<customBackground.serviceBaseUrl>/<image-path>`  
   Make sure your web server is running and that the specified base URL responds
   correctly.

5. **CORS Requirement:**  
   You can use any web server of your choice, but ensure that it includes an
   `Access-Control-Allow-Origin: *` header in its responses so the app can load
   images without cross-origin issues.

## Multiple Account Profiles

With [`multiAccount.enabled`](configuration.md), custom backgrounds work in
every profile. All profiles use the same `customBackground.serviceBaseUrl`.

## How Images Are Found

The app no longer downloads a `config.json` list from your server, and a
`config.json` that your server still provides is ignored. It only redirects the
background images that Teams itself requests (the ones under
`/evergreen-assets/backgroundimages/`) to
`<customBackground.serviceBaseUrl>/<image-path>`.

:::note Replacing Teams Backgrounds
Teams does not learn about your files. To replace a background, serve your image
at the filename Teams requests, together with its thumbnail at the thumbnail
filename. For example, if Teams requests
`https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/<name>.jpg`
and your `customBackground.serviceBaseUrl` is `https://example.com`, the app
fetches `https://example.com/<name>.jpg`. A file with a name Teams never
requests is not shown.
:::

## Setup Examples

### Local Web Server Setup

#### Using Python HTTP Server
```bash
# Navigate to your images directory
cd /path/to/your/images

# Start a simple HTTP server
python3 -m http.server 8080

# Configure Teams for Linux
teams-for-linux --customBackground.enabled=true --customBackground.serviceBaseUrl=http://localhost:8080
```

#### Using Node.js HTTP Server
```bash
# Install http-server globally
npm install -g http-server

# Navigate to your images directory
cd /path/to/your/images

# Start server with CORS enabled
http-server -p 8080 --cors

# Configure Teams for Linux
teams-for-linux --customBackground.enabled=true --customBackground.serviceBaseUrl=http://localhost:8080
```

### Advanced Configuration

#### Persistent Configuration
Add to your `~/.config/teams-for-linux/config.json`:

```json
{
  "customBackground": {
    "enabled": true,
    "serviceBaseUrl": "http://localhost:8080"
  }
}
```

#### Corporate Environment Setup
For corporate environments with existing web infrastructure:

```json
{
  "customBackground": {
    "enabled": true,
    "serviceBaseUrl": "https://intranet.company.com/teams-backgrounds"
  }
}
```

## Troubleshooting

### Common Issues

#### Backgrounds Not Loading
1. **Check CORS headers**: Ensure your web server includes `Access-Control-Allow-Origin: *`
2. **Verify URL accessibility**: Test that `<customBackground.serviceBaseUrl>/<image-path>` is reachable
3. **Check image paths**: Ensure image files exist at the specified paths

#### Poor Performance
1. **Optimize image sizes**: Use recommended resolutions (1920x1080 for full, 280x158 for thumbnails)
2. **Use local server**: Host images locally for better performance

### Debug Mode
Enable debug logging to troubleshoot custom background issues:

```bash
teams-for-linux --logConfig.transports.console.level=debug --customBackground.enabled=true
```

## Security Considerations

:::warning Security Notice
- Only host custom backgrounds on trusted servers
- Regularly review and update background image content
- Consider bandwidth usage in corporate environments
- Ensure CORS configuration doesn't overly expose your server
:::

### Best Practices
1. **Use HTTPS**: Secure your background image server with SSL/TLS
2. **Validate Content**: Ensure background images are appropriate for business use
3. **Monitor Usage**: Track bandwidth and server load from background requests
4. **Regular Updates**: Keep background collection fresh and relevant

## Related Documentation

- [Configuration Options](configuration.md) - Complete configuration reference
- [IPC API](development/ipc-api.md) - Background management IPC channels