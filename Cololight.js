import udp from "@SignalRGB/udp";
export function Name() { return "Cololight"; }
export function Version() { return "2.0.0"; }
export function Type() { return "network"; }
export function Publisher() { return "WhirlwindFX"; }
export function Size() { return [1, 62]; }
export function DefaultPosition() {return [75, 70]; }
export function DefaultScale(){return 1.0;}
export function SubdeviceController() { return false; }

/* global
controller:readonly
discovery: readonly
TurnOffOnShutdown:readonly
LightingMode:readonly
forcedColor:readonly
HardwareBrightness:readonly
*/

export function ControllableParameters() {
	return [
		{property:"TurnOffOnShutdown", group:"settings", label:"Turn off on shutdown", description: "This turns off the device during shutdown of the app", type:"boolean", default:"false"},
		{property:"HardwareBrightness", group:"lighting", label:"Hardware Brightness", description: "Controls the device's hardware brightness level", step:"1", type:"number", min:"1", max:"100", default:"50"},
		{property:"LightingMode", group:"lighting", label:"Lighting Mode", description: "Determines where the device's RGB comes from", type:"combobox", values:["Canvas","Canvas Multi", "Forced", "Savasana", "Sunrise", "Unicorns", "Pensieve", "The Circus", "Instashare", "Eighties", "Cherry Blossoms", "Rainbow", "Christmas"], default:"Canvas"},
		{property:"forcedColor", group:"lighting", label:"Forced Color", description: "The color used when 'Forced' Lighting Mode is enabled", min:"0", max:"360", type:"color", default:"#009bde"},
	];
}

// Mode tracking variables
let g_currentBrightness = 0;
let g_sCurrentMode = "";
let g_sCurrentForced = "";
let bInDynamicMode = false;

// Modes map for color modes
const modes = new Map();
modes.set("Off", [0x00,0x00,0x00,0x00]);
modes.set("Dynamic", [0x81,0x00,0x00,0x00]);
modes.set("Savasana", [0x04,0x97,0x04,0x00]);
modes.set("Sunrise",[0x01,0xc1,0x0a,0x00]);
modes.set("Unicorns",[0x04,0x97,0x04,0x00]);
modes.set("Pensieve",[0x01,0xc1,0x0a,0x00]);
modes.set("The Circus",[0x04,0x81,0x01,0x30]);
modes.set("Instashare",[0x03,0xbc,0x01,0x90]);
modes.set("Eighties",[0x04,0x9a,0x00,0x00]);
modes.set("Cherry Blossoms",[0x04,0x94,0x08,0x00]);
modes.set("Rainbow",[0x05,0xbd,0x06,0x90]);
modes.set("Christmas",[0x06,0x8B,0x09,0x00]);

/** @type {CololightProtocol} */
let cololight;

export function Initialize(){
	device.addFeature("udp");

	device.setName(controller.name);
	device.setImageFromUrl(controller.deviceImage);

	cololight = new CololightProtocol(controller.ip, controller.model);

	// Set initial brightness
	cololight.SetBrightness(HardwareBrightness);
	g_sCurrentMode = "None";
}

function SyncBrightness(){
	if (g_currentBrightness !== HardwareBrightness){
		cololight.SetBrightness(HardwareBrightness);
	}
}

function SyncMode(){
	if (g_sCurrentMode !== LightingMode){
		g_sCurrentMode = LightingMode;
		if (g_sCurrentMode === "Canvas"){
			cololight.SetDynamicLightMode();
		} else if (g_sCurrentMode === "Canvas Multi") {
			cololight.SetDynamicLightMode();
		} else if (g_sCurrentMode === "Forced"){
			device.log("Forced: "+forcedColor);
			bInDynamicMode = false;
			g_sCurrentForced = "";
		} else {
			cololight.SetColorMode(g_sCurrentMode);
			bInDynamicMode = false;
		}
	}
}

export function Render(){
	SyncBrightness();
	SyncMode();

	if (g_sCurrentMode === "Canvas"){
		cololight.MonocolorSend();
	} else if (g_sCurrentMode === "Canvas Multi"){
		cololight.MultiTileSend();
	} else if (g_sCurrentMode === "Forced"){
		cololight.ForcedSend();
	}
}

export function Shutdown(SystemSuspending){
	if(TurnOffOnShutdown){
		cololight.Blackout();
	}
}

// -------------------------------------------<( Discovery Service )>--------------------------------------------------

export function DiscoveryService() {
	this.IconUrl = "https://assets.signalrgb.com/brands/cololight/logo.png";

	// Listen to local broadcast address, on port 12345
	this.UdpBroadcastPort = 12345;
	this.UdpListenPort = 12345;
	this.UdpBroadcastAddress = "255.255.255.255";

	this.firstRun = true;
	this.timeSinceLastReq = 0;
	this.Retries = 5;
	this.RetryCount = 0;

	this.cache = new IPCache();

	this.Initialize = function() {
		service.log("Searching for Cololight network devices...");
	};

	this.LoadCachedDevices = function(){
		service.log("Loading Cached Devices...");

		for(const [key, value] of this.cache.Entries()){
			service.log(`Found Cached Device: [${key}: ${JSON.stringify(value)}]`);
			this.CreateControllerDevice(value);

			if(value.paired === true){
				this.link(value);
			}
		}
	};

	this.Update = function() {
		if(this.firstRun){
			this.LoadCachedDevices();
			this.firstRun = false;
		}

		for(const cont of service.controllers){
			cont.obj.update();
		}

		if (this.timeSinceLastReq <= 0){
			service.log("Broadcasting device scan...");
			service.broadcast("Z-SEARCH * \r\n");
			this.timeSinceLastReq = 10;
			this.RetryCount++;
		}

		this.timeSinceLastReq--;
	};

	this.Shutdown = function(){

	};

	this.ResponseStringToObj = function(sResponse) {
		const response = {};
		const sResp = sResponse.toString().split("\r\n");

		for(const sLine of sResp){
			const vPair = sLine.split("=");

			if (vPair.length === 2) {
				response[vPair[0].toString().toLowerCase()] = vPair[1].toString();
			}
		}

		return response;
	};

	this.Discovered = function(value) {
		// Convert response to object.
		const response = this.ResponseStringToObj(value.response);

		service.log("DISC: "+JSON.stringify(response));
		const bIsCololight = response.subkey && (response.subkey === "C32" || response.subkey === "HC32" || response.subkey === "HKC32");

		if (bIsCololight) {
			value.response = response;

			if(!this.cache.Has(value.id)){
				this.CreateControllerDevice(value);
			}else{
				const cachedController = this.cache.Get(value.id);
				const controller = service.getController(cachedController.id);
				if(controller){
					controller.updateWithValue(value);
				}
			}
		}
	};

	this.CreateControllerDevice = function(value){
		if(this.cache.Has(value.id)){
			service.log("Device found in cache, updating controller!");
			const cachedController = this.cache.Get(value.id);
			const controller = service.getController(cachedController.id);

			if(controller === undefined){
				service.log("Device controller not found, creating controller!");
				service.addController(new CololightController(value));
			}else{
				controller.updateWithValue(value);
			}
		} else {
			service.log("Device not found in cache, creating controller!");
			service.addController(new CololightController(value));
		}
	};

	this.link = function(controllerObj){
		service.log(`Linking controller: ${controllerObj.id} - Paired: ${controllerObj.paired}`);

		const cachedController = this.cache.Get(controllerObj.id);
		const controller = service.getController(cachedController.id);

		controller.paired = true;

		// Update controller
		controller.updateWithValue(controller);
		service.announceController(controller);

		// Update cache
		this.cacheControllerInfo(controller);

		service.log(`Linked controller: ${controller.id} - Paired: ${controller.paired}`);
	};

	this.unlink = function(controllerObj) {
		service.log(`Unlinking controller: ${JSON.stringify(controllerObj)}`);

		const cachedController = this.cache.Get(controllerObj.id);
		const controller = service.getController(cachedController.id);

		controller.paired = false;

		controller.updateWithValue(controller);
		service.suppressController(controller);

		// Update cache
		this.cacheControllerInfo(controller);
	};

	this.remove = function(controllerObj = false){
		if (controllerObj) {
			service.log(`Removing from cache: ${controllerObj.id}`);
			this.cache.Remove(controllerObj.id);

			service.log(`Removing controller: ${controllerObj.id}`);
			service.suppressController(controllerObj);
			service.removeController(controllerObj);
		} else {
			this.cache.PurgeCache();
			const cachedDevices = this.cache.Entries();
			console.log(cachedDevices);

			for(const [key, value] of cachedDevices){
				service.log(`Removing Cached Device: [${key}: ${JSON.stringify(value)}]`);
				service.suppressController(value);
				service.removeController(value);
			}

			this.cache.DumpCache();
		}
	};

	this.cacheControllerInfo = function(value) {
		discovery.cache.Add(
			value.id, {
				id: value.id,
				paired: value.paired,
				ip: value.ip,
				port: value.port,
				name: value.name,
				model: value.model,
				modelname: value.modelname,
				deviceImage: value.deviceImage,
				initialized: value.initialized
			}
		);
	};
}

class CololightController{
	constructor(value){
		this.id = value?.id ?? "Unknown ID";
		this.paired = value?.paired ?? false;
		this.initialized = false;

		let response;

		// Handle discovery or cached device
		if (value.response && typeof value.response === 'string') {
			response = this.ResponseStringToObj(value.response);
		} else {
			response = value.response || value;
		}

		service.log(response);

		this.ip = value.ip;
		this.port = value.port || 8900;
		this.model = response?.subkey || value.model || "Unknown";
		this.modelname = this.modelToName(this.model);
		this.deviceImage = this.modelToImage(this.model);
		this.name = value.name || `${this.modelname} ${this.id.slice(-8)}`;

		this.DumpControllerInfo();

		if(this.name !== "Unknown") {
			this.cacheControllerInfo(this);
		}
	}

	ResponseStringToObj(sResponse) {
		const response = {};
		const sResp = sResponse.toString().split("\r\n");

		for(const sLine of sResp){
			const vPair = sLine.split("=");

			if (vPair.length === 2) {
				response[vPair[0].toString().toLowerCase()] = vPair[1].toString();
			}
		}

		return response;
	}

	modelToName(model) {
		if (model === "C32"){
			return "Hexa";
		} else if (model === "HC32"){
			return "Hexa";
		} else if (model === "HKC32"){
			return "Strip";
		} else {
			return "Cololight";
		}
	}

	modelToImage(model) {
		if (model === "C32"){
			return "https://assets.signalrgb.com/devices/brands/cololight/misc/wifi-device.png";
		} else if (model === "HC32"){
			return "https://assets.signalrgb.com/devices/brands/cololight/misc/wifi-device.png";
		} else if (model === "HKC32"){
			return "https://assets.signalrgb.com/devices/brands/cololight/misc/strips.png";
		} else {
			return "https://assets.signalrgb.com/devices/brands/cololight/misc/wifi-device.png";
		}
	}

	DumpControllerInfo(){
		service.log(`id: ${this.id}`);
		service.log(`ip: ${this.ip}`);
		service.log(`port: ${this.port}`);
		service.log(`model: ${this.model}`);
		service.log(`modelname: ${this.modelname}`);
		service.log(`name: ${this.name}`);
	}

	updateWithValue(value){
		this.id = value.id || this.id;
		this.paired = value.paired !== undefined ? value.paired : this.paired;

		let response;

		// Handle discovery or cached device
		if (value.response && typeof value.response === 'string') {
			response = this.ResponseStringToObj(value.response);
		} else {
			response = value.response || value;
		}

		this.ip = value.ip || this.ip;
		this.port = value.port || this.port;
		this.model = response?.subkey || value.model || this.model;
		this.modelname = this.modelToName(this.model);
		this.deviceImage = this.modelToImage(this.model);
		this.name = value.name || this.name;

		service.updateController(this);
	}

	update(){
		if(!this.initialized){
			this.initialized = true;
			service.updateController(this);
		}
	}

	cacheControllerInfo(value){
		discovery.cache.Add(
			value.id, {
				id: value.id,
				paired: value.paired,
				ip: value.ip,
				port: value.port,
				name: value.name,
				model: value.model,
				modelname: value.modelname,
				deviceImage: value.deviceImage,
				initialized: value.initialized
			}
		);
	}
}

class CololightProtocol {
	constructor(ip, model){
		this.ip = ip;
		this.port = 8900;
		this.model = model;
		this.g_iPacketSeq = 0;
	}

	SetBrightness(aiBrightness){
		device.log("Setting brightness to "+aiBrightness);

		if (aiBrightness > 100) { aiBrightness = 100;}
		else if (aiBrightness < 0) { aiBrightness = 0; }

		const packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x00, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x20, // size (of what follows)

			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			0x21, // SeqN
			0x00, 0x00, 0x00, 0x00, // DSTID
			0x00, 0x00, 0x00, 0x00, // SRCID
			0x00, // SEC
			0x04, // VERB
			0x21, // CTAG
			0x03, // LEN

			0x01,
			0xCF,

			aiBrightness
		];

		g_currentBrightness = aiBrightness;

		udp.send(this.ip, this.port, packet);
	}

	SetColorMode(item){
		device.log("Setting color mode: "+item);

		let packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x00, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x20, // size (of what follows)

			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			0x21, // SeqN
			0x00, 0x00, 0x00, 0x00, // DSTID
			0x00, 0x00, 0x00, 0x00, // SRCID
			0x00, // SEC
			0x04, // VERB
			0x21, // CTAG
			0x06, // LEN

			0x02,
			0xFF
		];

		packet = packet.concat(modes.get(item));

		// Calc len.
		const len = packet.length - 10;
		packet[9] = len;

		udp.send(this.ip, this.port, packet);
	}

	SetDynamicLightMode(){
		if (bInDynamicMode) return;

		this.g_iPacketSeq = 0x21;

		device.log("Enabling Dynamic Lighting Mode");

		const packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x00, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x20, // size (of what follows)

			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			0x21, // SeqN
			0x00, 0x00, 0x00, 0x00, // DSTID
			0x00, 0x00, 0x00, 0x00, // SRCID
			0x00, // SEC
			0x04, // VERB
			0x21, // CTAG
			0x06, // LEN

			0x02,
			0xFF,
			0x81,0x00,0x00,0x00
		];

		// Calc len.
		const len = packet.length - 10;
		packet[9] = len;

		bInDynamicMode = true;

		udp.send(this.ip, this.port, packet);
	}

	SetSingleColorDynDir(){
		let packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x01, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x20, // size (of what follows)

			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			this.g_iPacketSeq, // SeqN

			0x1,
		];

		packet = packet.concat(device.color(0, 0));

		const len = packet.length - 10;
		packet[9] = len;

		udp.send(this.ip, this.port, packet);
	}

	SendSegmentWholeHex(){
		if (this.g_iPacketSeq > 0xFF){this.g_iPacketSeq = 0;}

		let packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x01, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x20, // size (of what follows)

			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			this.g_iPacketSeq, // SeqN

			0x2,
		];

		const pixels = 120;

		for(let iPacketIdx = 0; iPacketIdx < pixels; iPacketIdx++){
			const iStartIdx = iPacketIdx + 1;
			const iEndIdx = iStartIdx + 1;
			const iYCoord = (iPacketIdx / pixels) * 60;
			packet = packet.concat([iStartIdx, iEndIdx]);
			packet = packet.concat(device.color(0,iYCoord));
		}

		const len = packet.length - 10;
		packet[8] = (len & 0x0000ff00) >> 8;
		packet[9] = (len & 0x000000ff);

		udp.send(this.ip, this.port, packet);
	}

	SendSolidColor(r, g, b) {
		const packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x00, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x23, // size
			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			0x22, // SN
			0x00, 0x00, 0x00, 0x00, //DSTID
			0x00, 0x00, 0x00, 0x00, //SRCID
			0x00, // SEC
			0x04, // VERB
			0x24, // CTAG
			0x06, // LEN

			0x02,
			0xFF,

			0x00, r, g, b //color
		];

		udp.send(this.ip, this.port, packet);
	}

	Blackout() {
		const packet = [0x53, 0x5A,
			0x30, 0x30,
			0x00, 0x00, // 0x0001 = buffer mode
			0x00, 0x00, 0x00, 0x23, // size
			0x00, 0x00, 0x00, 0x00, //security 1
			0x00, 0x00, 0x00, 0x00, //security 2
			0x00, 0x00, 0x00, 0x00, //security 3
			0x00, 0x00, 0x00, 0x00, //security 4

			0x22, // SN
			0x00, 0x00, 0x00, 0x00, //DSTID
			0x00, 0x00, 0x00, 0x00, //SRCID
			0x00, // SEC
			0x04, // VERB
			0x24, // CTAG
			0x06, // LEN

			0x02,
			0xFF,

			0x00, 0x00, 0x00, 0x00 //color
		];

		udp.send(this.ip, this.port, packet);
	}

	MonocolorSend() {
		this.SetSingleColorDynDir();
	}

	MultiTileSend(){
		this.SendSegmentWholeHex();
	}

	ForcedSend(){
		if (g_sCurrentForced !== forcedColor){
			this.SendSolidColor(Math.floor(forcedColor.r * 255),
							Math.floor(forcedColor.g * 255),
							Math.floor(forcedColor.b * 255));
			g_sCurrentForced = forcedColor;
			device.log("Sending forced: "+forcedColor);
		}
	}
}

class IPCache{
	constructor(){
		this.cacheMap = new Map();
		this.persistanceId = "ipCache";
		this.persistanceKey = "cache";

		this.PopulateCacheFromStorage();
	}

	Add(key, value){
		service.log(`Adding ${key} to IP Cache...`);

		this.cacheMap.set(key, value);
		this.Persist();
	}

	Remove(key){
		this.cacheMap.delete(key);
		this.Persist();
	}

	Has(key){
		return this.cacheMap.has(key);
	}

	Get(key){
		return this.cacheMap.get(key);
	}

	Entries(){
		return this.cacheMap.entries();
	}

	PurgeCache() {
		service.removeSetting(this.persistanceId, this.persistanceKey);
		service.log("Purging IP Cache from storage!");
	}

	PopulateCacheFromStorage(){
		service.log("Populating IP Cache from storage...");

		const storage = service.getSetting(this.persistanceId, this.persistanceKey);

		if(storage === undefined){
			service.log(`IP Cache is empty...`);
			return;
		}

		let mapValues;

		try{
			mapValues = JSON.parse(storage);
		}catch(e){
			service.log(e);
		}

		if(mapValues === undefined){
			service.log("Failed to load cache from storage! Cache is invalid!");
			return;
		}

		if(mapValues.length === 0){
			service.log(`IP Cache is empty...`);
		}

		this.cacheMap = new Map(mapValues);
	}

	Persist(){
		service.log("Saving IP Cache...");
		service.saveSetting(this.persistanceId, this.persistanceKey, JSON.stringify(Array.from(this.cacheMap.entries())));
	}

	DumpCache(){
		for(const [key, value] of this.cacheMap.entries()){
			service.log([key, value]);
		}
	}
}

export function ImageUrl(){
	return "https://assets.signalrgb.com/devices/brands/cololight/misc/wifi-device.png";
}

// Test function to create 10 mock controllers
export function CreateTestControllers() {
	const testControllers = [];

	for (let i = 1; i <= 10; i++) {
		const mockController = {
			id: `AABBCCDDEE${String(i).padStart(2, '0')}`,
			ip: `192.168.1.${100 + i}`,
			port: 8900,
			paired: false,
			name: `Test Cololight ${i}`,
			model: i % 3 === 0 ? "HKC32" : i % 2 === 0 ? "HC32" : "C32", // Alternate between models
			modelname: i % 3 === 0 ? "Strip" : "Hexa",
			deviceImage: i % 3 === 0 ?
				"https://assets.signalrgb.com/devices/brands/cololight/misc/strips.png" :
				"https://assets.signalrgb.com/devices/brands/cololight/misc/wifi-device.png",
			initialized: false,
			response: {
				subkey: i % 3 === 0 ? "HKC32" : i % 2 === 0 ? "HC32" : "C32"
			}
		};

		testControllers.push(mockController);

		// Add each controller to the service
		service.addController(new CololightController(mockController));
		service.log(`Test controller ${i} added: ${mockController.name}`);
	}

	return testControllers;
}
