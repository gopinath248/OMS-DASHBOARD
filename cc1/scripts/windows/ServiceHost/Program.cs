using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

const string ServiceName = "SmartCP";

if (args.Length == 2 && args[0] == "--protect-config")
{
    ProtectConfiguration(args[1]);
    return;
}

if (args.Length == 2 && args[0] == "--validate-config")
{
    ValidateConfiguration(args[1]);
    return;
}

if (args.Length != 0)
{
    throw new InvalidOperationException("Unsupported service host command.");
}

var builder = Host.CreateApplicationBuilder(args);
builder.Services.AddWindowsService(options => options.ServiceName = ServiceName);
builder.Services.AddHostedService<SmartCpWorker>();
await builder.Build().RunAsync();

static void ProtectConfiguration(string filePath)
{
    var input = Console.In.ReadToEnd().TrimStart('\uFEFF');
    var incoming = JsonSerializer.Deserialize<Dictionary<string, string>>(input)
        ?? throw new InvalidOperationException("Configuration input is empty.");
    var merged = File.Exists(filePath)
        ? JsonSerializer.Deserialize<Dictionary<string, string>>(Dpapi.Unprotect(File.ReadAllBytes(filePath)))
            ?? new Dictionary<string, string>(StringComparer.Ordinal)
        : new Dictionary<string, string>(StringComparer.Ordinal);

    foreach (var (key, value) in incoming)
    {
        if (string.IsNullOrWhiteSpace(key) || value is null)
        {
            throw new InvalidOperationException("Configuration contains an invalid entry.");
        }

        merged[key] = value;
    }

    var encrypted = Dpapi.Protect(JsonSerializer.SerializeToUtf8Bytes(merged));
    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(filePath))!);
    File.WriteAllBytes(filePath, encrypted);
    Console.WriteLine("Protected configuration saved.");
}

static void ValidateConfiguration(string filePath)
{
    var config = JsonSerializer.Deserialize<Dictionary<string, string>>(Dpapi.Unprotect(File.ReadAllBytes(filePath)))
        ?? throw new InvalidOperationException("Protected configuration is invalid.");
    var required = new[] { "DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "JWT_SECRET", "SESSION_SECRET" };
    var missing = required.Where(key => !config.TryGetValue(key, out var value) || string.IsNullOrEmpty(value)).ToArray();
    if (missing.Length > 0)
    {
        throw new InvalidOperationException("Protected configuration is missing required values.");
    }

    Console.WriteLine("Protected configuration is readable.");
}

sealed class SmartCpWorker : BackgroundService
{
    private const string ConfigFileName = "service.dpapi";
    private readonly ILogger<SmartCpWorker> logger;
    private readonly object logLock = new();
    private Process? child;
    private string logPath = string.Empty;
    private string[] secrets = [];

    public SmartCpWorker(ILogger<SmartCpWorker> logger)
    {
        this.logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            var dataRoot = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
                "Smart CP");
            var configPath = Path.Combine(dataRoot, "config", ConfigFileName);
            var config = JsonSerializer.Deserialize<Dictionary<string, string>>(Dpapi.Unprotect(File.ReadAllBytes(configPath)))
                ?? throw new InvalidOperationException("Smart CP protected configuration is invalid.");

            var applicationRoot = AppContext.BaseDirectory;
            var nodePath = Path.Combine(applicationRoot, "node.exe");
            var serverPath = Path.Combine(applicationRoot, "api", "index.mjs");
            logPath = Path.Combine(dataRoot, "logs", "smartcp-service.log");
            Directory.CreateDirectory(Path.GetDirectoryName(logPath)!);
            secrets = config
                .Where(item => item.Key.EndsWith("PASSWORD", StringComparison.Ordinal) ||
                               item.Key.EndsWith("SECRET", StringComparison.Ordinal))
                .Select(item => item.Value)
                .Where(value => value.Length > 0)
                .Distinct(StringComparer.Ordinal)
                .ToArray();

            var startInfo = new ProcessStartInfo
            {
                FileName = nodePath,
                WorkingDirectory = applicationRoot,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            startInfo.ArgumentList.Add("--enable-source-maps");
            startInfo.ArgumentList.Add(serverPath);
            foreach (var (key, value) in config)
            {
                startInfo.Environment[key] = value;
            }

            startInfo.Environment["NODE_ENV"] = "production";
            startInfo.Environment["RUN_DATABASE_INIT"] = "false";
            startInfo.Environment["SMART_CP_PROTECTED_CONFIG"] = "true";
            startInfo.Environment["HOST"] = "127.0.0.1";
            startInfo.Environment["PORT"] = "5000";
            startInfo.Environment["SMART_CP_DATA_DIR"] = Path.Combine(dataRoot, "data");
            startInfo.Environment["SMART_CP_WEB_ROOT"] = Path.Combine(applicationRoot, "public");

            child = new Process { StartInfo = startInfo, EnableRaisingEvents = true };
            child.OutputDataReceived += (_, eventArgs) => WriteLog(eventArgs.Data);
            child.ErrorDataReceived += (_, eventArgs) => WriteLog(eventArgs.Data);
            if (!child.Start())
            {
                throw new InvalidOperationException("The Smart CP backend process did not start.");
            }

            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            WriteLog("Smart CP backend process started.");
            await child.WaitForExitAsync(stoppingToken);
            if (!stoppingToken.IsCancellationRequested)
            {
                throw new InvalidOperationException($"Smart CP backend exited with code {child.ExitCode}.");
            }
        }

        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Smart CP background process failed.");
            throw;
        }
        finally
        {
            StopChild();
        }
    }

    public override Task StopAsync(CancellationToken cancellationToken)
    {
        StopChild();
        return base.StopAsync(cancellationToken);
    }

    private void StopChild()
    {
        if (child is null)
        {
            return;
        }

        try
        {
            if (!child.HasExited)
            {
                child.Kill(entireProcessTree: true);
                child.WaitForExit(5000);
                WriteLog("Smart CP backend process stopped.");
            }
        }
        catch (InvalidOperationException)
        {
        }
    }

    private void WriteLog(string? line)
    {
        if (string.IsNullOrEmpty(line))
        {
            return;
        }

        foreach (var secret in secrets)
        {
            line = line.Replace(secret, "[REDACTED]", StringComparison.Ordinal);
        }

        lock (logLock)
        {
            var entry = $"{DateTimeOffset.Now:O} {line}{Environment.NewLine}";
            File.AppendAllText(logPath, entry, Encoding.UTF8);
        }
    }
}
